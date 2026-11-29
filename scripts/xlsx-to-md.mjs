#!/usr/bin/env node
/**
 * Turns docs/qa/Final_Test_case_report.xlsx into docs/qa/test-cases.md so the
 * test cases can be read on GitHub. Run with: npm run qa:docs
 *
 * No dependencies: an .xlsx file is a zip of XML files, read here with
 * node:zlib. Only the first worksheet is used. The header row is the first row
 * with a "Status" cell (a title row above it is skipped); every column in the
 * sheet is written to the Markdown table, in sheet order.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const XLSX_NAME = "Final_Test_case_report.xlsx";
const SOURCE = join(root, "docs/qa", XLSX_NAME);
const TARGET = join(root, "docs/qa/test-cases.md");

/** Columns always shown, even before they are added to the sheet. */
const REQUIRED_COLUMNS = ["Retest Result", "Retest Status"];

// ---------- zip ----------

/** Reads every file in a zip archive into a Map of name -> Buffer. */
function unzip(buf) {
  // End of central directory record: search backwards for its signature.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Not a zip file (no end of central directory)");

  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const files = new Map();

  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("Bad zip entry");
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);

    const start =
      local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    if (method === 0) files.set(name, raw);
    else if (method === 8) files.set(name, inflateRawSync(raw));
    else throw new Error(`Unsupported zip compression (${method}) in ${name}`);

    p += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

// ---------- xml ----------

const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e) => {
    const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
    const k = e.toLowerCase();
    if (k in named) return named[k];
    return String.fromCodePoint(
      k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10),
    );
  });

/** Joins all <t> text runs inside a fragment (plain or rich text). */
const textOf = (xml) =>
  [...xml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
    .map((m) => decode(m[1]))
    .join("");

function sharedStrings(files) {
  const xml = files.get("xl/sharedStrings.xml")?.toString("utf8") ?? "";
  return [...xml.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1]));
}

/** Column letters ("A", "AB") -> zero-based index. */
const colIndex = (letters) =>
  [...letters].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

function firstSheetPath(files) {
  const wb = files.get("xl/workbook.xml").toString("utf8");
  const rels = files.get("xl/_rels/workbook.xml.rels").toString("utf8");
  const sheet = wb.match(/<sheet\b[^>]*\br:id="([^"]+)"/);
  if (!sheet) throw new Error("Workbook has no sheets");
  const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)]
    .map((m) => m[0])
    .find((r) => r.includes(`Id="${sheet[1]}"`));
  const target = rel?.match(/Target="([^"]+)"/)?.[1];
  if (!target) throw new Error("Cannot find the first worksheet");
  return target.startsWith("/") ? target.slice(1) : `xl/${target}`;
}

/** Returns the sheet as an array of rows, each an array of strings. */
function readRows(files) {
  const strings = sharedStrings(files);
  const xml = files.get(firstSheetPath(files)).toString("utf8");
  const rows = [];
  for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const body = c[2] ?? "";
      const ref = attrs.match(/\br="([A-Z]+)\d+"/)?.[1];
      const type = attrs.match(/\bt="([^"]+)"/)?.[1];
      const v = body.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let value = "";
      if (type === "s") value = strings[Number(v)] ?? "";
      else if (type === "inlineStr") value = textOf(body);
      else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
      else if (v !== undefined) value = decode(v);
      cells[ref ? colIndex(ref) : cells.length] = value;
    }
    rows.push(Array.from(cells, (x) => x ?? ""));
  }
  return rows;
}

// ---------- markdown ----------

/** Makes a value safe inside a Markdown table cell. */
const cell = (s) =>
  String(s ?? "")
    .trim()
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r\n|\r|\n/g, "<br>");

const tableRow = (cells) => `| ${cells.join(" | ")} |`;

function toMarkdown(rows) {
  const headerAt = rows.findIndex((r) =>
    r.some((v) => v.trim().toLowerCase() === "status"),
  );
  if (headerAt < 0) throw new Error('No header row with a "Status" column');
  const headerRow = rows[headerAt];
  const columns = headerRow.map((h) => h.trim());
  // Drop trailing columns with no header.
  while (columns.length && !columns[columns.length - 1]) columns.pop();
  for (const name of REQUIRED_COLUMNS) {
    if (!columns.some((c) => c.toLowerCase() === name.toLowerCase())) {
      columns.push(name);
    }
  }

  const find = (name) =>
    columns.findIndex((c) => c.toLowerCase() === name.toLowerCase());
  const statusCol = find("Status");

  // Data rows: skip rows where every cell is empty.
  const data = rows
    .slice(headerAt + 1)
    .map((r) => columns.map((_, i) => r[i] ?? ""))
    .filter((r) => r.some((v) => v.trim()));

  const counts = { Pass: 0, Fail: 0, "Not Executed": 0 };
  const other = new Map();
  for (const r of data) {
    const s = r[statusCol].trim().toLowerCase().replace(/\s+/g, " ");
    if (s === "pass" || s === "passed") counts.Pass++;
    else if (s === "fail" || s === "failed") counts.Fail++;
    else if (s === "" || s === "not executed" || s === "not run")
      counts["Not Executed"]++;
    else
      other.set(r[statusCol].trim(), (other.get(r[statusCol].trim()) ?? 0) + 1);
  }

  const lines = [
    "# Test Cases: Dulmi Hettiarachchi Portfolio Website",
    "",
    `<!-- Generated from ${XLSX_NAME} by scripts/xlsx-to-md.mjs. Do not edit by hand: update the .xlsx file and run "npm run qa:docs". -->`,
    "",
    "| Item | Details |",
    "|---|---|",
    "| Live site | https://dulmi-portfolio.vercel.app |",
    `| Excel version | [Download ${XLSX_NAME}](${XLSX_NAME}) |`,
    "| Bug reports | [bug-reports.md](bug-reports.md) |",
    "",
    "## Summary",
    "",
    "| Total | Pass | Fail | Not Executed |",
    "|---|---|---|---|",
    tableRow([data.length, counts.Pass, counts.Fail, counts["Not Executed"]]),
    "",
  ];
  if (other.size) {
    lines.push(
      `Other status values: ${[...other].map(([k, n]) => `${cell(k)} (${n})`).join(", ")}.`,
      "",
    );
  }
  lines.push(
    "## Test cases",
    "",
    tableRow(columns.map(cell)),
    tableRow(columns.map(() => "---")),
    ...data.map((r) => tableRow(r.map(cell))),
    "",
  );
  return lines.join("\n");
}

const rows = readRows(unzip(readFileSync(SOURCE)));
const md = toMarkdown(rows);
writeFileSync(TARGET, md);
console.log(`Wrote ${TARGET}.`);
