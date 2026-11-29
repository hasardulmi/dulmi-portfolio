import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// The QA docs are read on GitHub: every relative link and image must exist.
const DIR = "docs/qa";

test.describe("QA docs", () => {
  const read = (file: string) => fs.readFileSync(path.join(DIR, file), "utf8");

  /** The lines of one "## heading" section. */
  const section = (md: string, heading: string) => {
    const lines = md.split("\n");
    const start = lines.indexOf(`## ${heading}`);
    expect(start, `section "${heading}"`).toBeGreaterThanOrEqual(0);
    const end = lines.findIndex((l, i) => i > start && l.startsWith("## "));
    return lines.slice(start + 1, end < 0 ? undefined : end);
  };

  /** Table body rows of a section, split into cells (escaped pipes kept). */
  const rows = (lines: string[]) =>
    lines
      .filter((l) => l.startsWith("| ") && !/^\|\s*-/.test(l))
      .slice(1)
      .map((l) =>
        l
          .slice(2, -2)
          .split(/(?<!\\)\s\|\s/)
          .map((c) => c.trim()),
      );

  for (const file of ["test-cases.md", "bug-reports.md"]) {
    test(`${file}: relative links and images point to real files`, () => {
      const md = read(file);
      const targets = [...md.matchAll(/\]\(([^)\s]+)\)/g)]
        .map((m) => m[1])
        .filter((t) => !/^(https?:|mailto:|#)/.test(t));
      expect(targets.length).toBeGreaterThan(0);
      for (const t of targets) {
        const [file2, anchor] = t.split("#");
        // Exact case: GitHub paths are case-sensitive even if Windows isn't.
        const parts = path.normalize(path.join(DIR, file2)).split(path.sep);
        let dir = ".";
        for (const part of parts) {
          expect(fs.readdirSync(dir), `${file} -> ${t}`).toContain(part);
          dir = path.join(dir, part);
        }
        if (anchor) {
          // GitHub makes "## BUG-001" into the anchor #bug-001.
          const headings = fs
            .readFileSync(dir, "utf8")
            .split("\n")
            .filter((l) => l.startsWith("#"))
            .map((l) =>
              l
                .replace(/^#+\s*/, "")
                .trim()
                .toLowerCase(),
            );
          expect(headings, `${file} -> ${t}`).toContain(anchor);
        }
      }
    });
  }

  test("test-cases.md has the report columns and one row per test case", () => {
    const md = read("test-cases.md");
    expect(md).toContain(
      "| Test Case ID | Test Scenario | Test Case Description | Pre-requisite | Test Steps | Test Data | Expected Results | Actual Results | Status |\n",
    );
    const cases = rows(section(md, "Test cases"));
    expect(cases.length).toBeGreaterThan(0);
    for (const r of cases) expect(r, r[0]).toHaveLength(9);
    expect(new Set(cases.map((r) => r[0])).size).toBe(cases.length);
  });

  test("test-cases.md shows the first run, the retests and the final result", () => {
    const md = read("test-cases.md");
    const cases = rows(section(md, "Test cases"));
    const status = cases.map((r) => r[8].toLowerCase());

    // Summary – First run: counted from the Status column.
    const first = rows(section(md, "Summary – First run"));
    expect(first).toEqual([
      [
        String(cases.length),
        String(status.filter((s) => s === "pass").length),
        String(status.filter((s) => s === "fail").length),
        String(status.filter((s) => s === "" || s === "not executed").length),
      ],
    ]);

    // Failed tests – fix and retest: one row per failed test, linked to its bug.
    const failedIds = cases.filter((r) => r[8] === "Fail").map((r) => r[0]);
    const retest = rows(section(md, "Failed tests – fix and retest"));
    expect([...new Set(retest.map((r) => r[0]))].sort()).toEqual(
      [...failedIds].sort(),
    );
    for (const [, bug, commit, date, result] of retest) {
      expect(bug).toMatch(
        /^\[BUG-\d{3}\]\(bug-reports\.md#bug-\d{3}\)$|^Pending$/,
      );
      expect(commit).toMatch(
        /^\[[0-9a-f]{7,40}\]\(https:\/\/github\.com\/hasardulmi\/dulmi-portfolio\/commit\/[0-9a-f]{7,40}\)$|^Pending$/,
      );
      expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$|^Pending$/);
      expect(result).not.toBe("");
    }

    // Final result after retest: a failed test is Pass only if retested Pass.
    const fixed = failedIds.filter((id) => {
      const rs = retest.filter((r) => r[0] === id);
      return rs.every((r) => r[4] === "Pass");
    }).length;
    const passFirst = status.filter((s) => s === "pass").length;
    expect(rows(section(md, "Final result after retest"))).toEqual([
      [
        String(cases.length),
        String(passFirst + fixed),
        String(failedIds.length - fixed),
      ],
    ]);
  });
});
