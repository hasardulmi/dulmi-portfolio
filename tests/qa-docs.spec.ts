import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

// The QA docs are read on GitHub: every relative link and image must exist.
const DIR = "docs/qa";

test.describe("QA docs", () => {
  for (const file of ["test-cases.md", "bug-reports.md"]) {
    test(`${file}: relative links and images point to real files`, () => {
      const md = fs.readFileSync(path.join(DIR, file), "utf8");
      const targets = [...md.matchAll(/\]\(([^)\s]+)\)/g)]
        .map((m) => m[1])
        .filter((t) => !/^(https?:|mailto:|#)/.test(t));
      expect(targets.length).toBeGreaterThan(0);
      for (const t of targets) {
        // Exact case: GitHub paths are case-sensitive even if Windows isn't.
        const parts = path.normalize(path.join(DIR, t)).split(path.sep);
        let dir = ".";
        for (const part of parts) {
          expect(fs.readdirSync(dir), `${file} -> ${t}`).toContain(part);
          dir = path.join(dir, part);
        }
      }
    });
  }

  test("test-cases.md has the summary and the report columns", () => {
    const md = fs.readFileSync(path.join(DIR, "test-cases.md"), "utf8");
    expect(md).toContain("| Total | Pass | Fail | Not Executed |");
    expect(md).toContain(
      "| Test Case ID | Test Scenario | Test Case Description | Pre-requisite | Test Steps | Test Data | Expected Results | Actual Results | Status |\n",
    );
    expect(md).not.toContain("Retest");
    // Every table row has the same number of cells (escaped pipes ignored).
    const rows = md
      .split("\n")
      .filter((l) => l.startsWith("| TC"))
      .map((l) => l.replace(/\\|/g, "").split("|").length);
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows).size).toBe(1);
  });
});
