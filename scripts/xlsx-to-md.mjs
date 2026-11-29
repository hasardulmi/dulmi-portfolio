#!/usr/bin/env node
/**
 * Builds docs/qa/test-cases.md from the two Excel reports so they can be read
 * on GitHub. Run with: npm run qa:docs
 *
 * - Final_Test_case_report.xlsx: header row has "Test Case ID" and "Status";
 *   the table shows the columns from Test Case ID up to and including Status.
 * - Final_Bug_report.xlsx: header row has "Bug ID", "Found in test", "Status",
 *   "Fixed in Commit", "Retest Date" and "Retest Result". Used for the
 *   "Failed tests – fix and retest" and "Final result after retest" tables.
 *
 * Read only: the .xlsx files are never written. No dependencies: an .xlsx file
 * is a zip of XML files, read here with node:zlib (first worksheet only).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const TEST_XLSX = "Final_Test_case_report.xlsx";
const BUG_XLSX = "Final_Bug_report.xlsx";
const TARGET = join(root, "docs/qa/test-cases.md");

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

const REPO = "https://github.com/hasardulmi/dulmi-portfolio";
const PENDING = "Pending";

const norm = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

/**
 * Finds the header row (the first row that has every one of `required`) and
 * returns the data rows below it as objects keyed by header name.
 */
function table(rows, required, label) {
  const headerAt = rows.findIndex((r) =>
    required.every((name) => r.some((v) => norm(v) === norm(name))),
  );
  if (headerAt < 0) {
    throw new Error(`${label}: no header row with ${required.join(", ")}`);
  }
  const header = rows[headerAt].map((h) => h.trim());
  const data = rows
    .slice(headerAt + 1)
    .filter((r) => r.some((v) => String(v).trim()))
    .map((r) =>
      Object.fromEntries(header.map((h, i) => [norm(h), (r[i] ?? "").trim()])),
    );
  return { header, data };
}

/** Excel stores dates as day numbers; show them as YYYY-MM-DD. */
function dateText(v) {
  if (/^\d+(\.\d+)?$/.test(v) && Number(v) > 20000 && Number(v) < 80000) {
    const d = new Date(Math.round((Number(v) - 25569) * 86400000));
    return d.toISOString().slice(0, 10);
  }
  return v;
}

const orPending = (v) => (String(v ?? "").trim() ? cell(v) : PENDING);

function commitLink(v) {
  const id = String(v ?? "").trim();
  if (!id) return PENDING;
  if (/^[0-9a-f]{7,40}$/i.test(id)) return `[${id}](${REPO}/commit/${id})`;
  return cell(id);
}

const bugLink = (id) =>
  id ? `[${cell(id)}](bug-reports.md#${id.toLowerCase()})` : PENDING;

function toMarkdown(testRows, bugRows) {
  // ----- test cases: columns from Test Case ID up to and including Status -----
  const tests = table(testRows, ["Test Case ID", "Status"], TEST_XLSX);
  const statusAt = tests.header.findIndex((h) => norm(h) === "status");
  const columns = tests.header.slice(0, statusAt + 1);
  const keys = columns.map(norm);

  const counts = { Pass: 0, Fail: 0, "Not Executed": 0 };
  const other = new Map();
  for (const t of tests.data) {
    const s = norm(t.status);
    if (s === "pass" || s === "passed") counts.Pass++;
    else if (s === "fail" || s === "failed") counts.Fail++;
    else if (s === "" || s === "not executed" || s === "not run")
      counts["Not Executed"]++;
    else other.set(t.status, (other.get(t.status) ?? 0) + 1);
  }

  // ----- bugs: which bug was found by which failed test -----
  const bugs = table(
    bugRows,
    ["Bug ID", "Found in test", "Retest Result"],
    BUG_XLSX,
  ).data.filter((b) => b["bug id"]);
  const failed = tests.data.filter((t) => /^fail(ed)?$/.test(norm(t.status)));
  const retestRows = failed.flatMap((t) => {
    const id = t["test case id"];
    const found = bugs.filter((b) =>
      b["found in test"].split(/[\s,;/]+/).some((x) => norm(x) === norm(id)),
    );
    return found.length ? found.map((b) => ({ id, bug: b })) : [{ id }];
  });

  // A failed test counts as Pass only when every linked retest is "Pass".
  const fixed = failed.filter((t) => {
    const rs = retestRows.filter((r) => r.id === t["test case id"]);
    return (
      rs.length > 0 &&
      rs.every((r) => r.bug && norm(r.bug["retest result"]) === "pass")
    );
  }).length;
  const finalPass = counts.Pass + fixed;
  const finalFail = counts.Fail - fixed;

  const lines = [
    "# Test Cases: Dulmi Hettiarachchi Portfolio Website",
    "",
    `<!-- Generated from ${TEST_XLSX} and ${BUG_XLSX} by scripts/xlsx-to-md.mjs. Do not edit by hand: update the .xlsx files and run "npm run qa:docs". -->`,
    "",
    "| Item | Details |",
    "|---|---|",
    "| Live site | https://dulmi-portfolio.vercel.app |",
    `| Excel version | [Download ${TEST_XLSX}](${TEST_XLSX}) |`,
    "| Bug reports | [bug-reports.md](bug-reports.md) |",
    "",
    "## Summary – First run",
    "",
    "| Total | Pass | Fail | Not Executed |",
    "|---|---|---|---|",
    tableRow([
      tests.data.length,
      counts.Pass,
      counts.Fail,
      counts["Not Executed"],
    ]),
    "",
  ];
  if (other.size) {
    lines.push(
      `Other status values: ${[...other].map(([k, n]) => `${cell(k)} (${n})`).join(", ")}.`,
      "",
    );
  }
  lines.push(
    "## Failed tests – fix and retest",
    "",
    "| Test case | Bug | Fixed in commit | Retest date | Retest result |",
    "|---|---|---|---|---|",
    ...retestRows.map(({ id, bug }) =>
      tableRow([
        cell(id),
        bugLink(bug?.["bug id"]),
        commitLink(bug?.["fixed in commit"]),
        orPending(dateText(bug?.["retest date"] ?? "")),
        orPending(bug?.["retest result"]),
      ]),
    ),
    "",
    "## Final result after retest",
    "",
    "| Total | Pass | Fail |",
    "|---|---|---|",
    tableRow([tests.data.length, finalPass, finalFail]),
    "",
  );
  if (counts["Not Executed"]) {
    lines.push(
      `${counts["Not Executed"]} test case(s) were not executed and are not counted as Pass or Fail.`,
      "",
    );
  }
  lines.push(
    "## Test cases",
    "",
    tableRow(columns.map(cell)),
    tableRow(columns.map(() => "---")),
    ...tests.data.map((t) => tableRow(keys.map((k) => cell(t[k])))),
    "",
  );
  return lines.join("\n");
}

const read = (name) =>
  readRows(unzip(readFileSync(join(root, "docs/qa", name))));
const md = toMarkdown(read(TEST_XLSX), read(BUG_XLSX));
writeFileSync(TARGET, md);
console.log(`Wrote ${TARGET}.`);
