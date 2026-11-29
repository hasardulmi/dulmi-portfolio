import fs from "node:fs";
import { test, expect, type Page } from "@playwright/test";
import { profile } from "../src/data/profile";
import { keyFigures, monthsInclusive } from "../src/data/figures";
import { sectionIds } from "../src/data/site";

const section = (page: Page, id: string) => page.locator(`section#${id}`);
const bodyText = async (page: Page) =>
  (await page.locator("body").innerText()).replace(/\s+/g, " ");

test.describe("Page structure and content rules", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("sections appear in the agreed order", async ({ page }) => {
    const ids = await page
      .locator("main > section, main > .marq")
      .evaluateAll((els) => els.map((el) => el.id).filter(Boolean));
    expect(ids).toEqual([...sectionIds]);
  });

  test("one H1, and every section has a heading", async ({ page }) => {
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(
      `${profile.hero.hello} ${profile.name}`,
    );
    for (const id of sectionIds.filter((id) => id !== "top")) {
      await expect(section(page, id).locator("h2")).toHaveCount(1);
    }
  });

  test("location is Sri Lanka only, never Gampaha", async ({ page }) => {
    const html = await page.content();
    expect(html).not.toMatch(/gampaha/i);
    expect(profile.location).toBe("Sri Lanka");
  });

  test('the company is always "MobiOS Private Limited"', async ({ page }) => {
    const text = await bodyText(page);
    expect(text).toContain("MobiOS Private Limited");
    expect(text).not.toMatch(/MobiOS(?! Private Limited)/);
    // Accessible names too.
    const html = await page.content();
    expect(html).not.toMatch(/MobiOS(?! Private Limited)/);
  });

  test("build tools are not presented as her skills", async ({ page }) => {
    const text = await bodyText(page);
    for (const tool of ["Astro", "TypeScript", "Tailwind", "Playwright"]) {
      expect(text).not.toContain(tool);
    }
    await expect(section(page, "projects")).toContainText(
      "Built with Claude Code",
    );
  });

  test("leadership: clubs card and no prefect line", async ({ page }) => {
    const clubs = section(page, "leadership").locator("li", {
      hasText: "University clubs",
    });
    await expect(clubs.locator("small")).toHaveText("University clubs");
    await expect(clubs.locator("h3")).toHaveText("LEO Club & LED Club");
    await expect(clubs.locator("p")).toHaveText(
      "Member of both clubs at the University of Kelaniya.",
    );
    await expect(section(page, "leadership").locator("li")).toHaveCount(4);
    expect(await bodyText(page)).not.toMatch(/prefect/i);
  });

  test("every Download CV link opens the PDF in a new tab", async ({
    page,
  }) => {
    const cv = page.locator('a[href$=".pdf"]');
    await expect(cv).toHaveCount(2);
    for (const link of await cv.all()) {
      await expect(link).toHaveAttribute("href", "/Dulmi-Hettiarachchi-CV.pdf");
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAccessibleName(
        "Download CV (PDF, opens in a new tab)",
      );
    }
  });

  test('every target="_blank" link has rel="noopener noreferrer"', async ({
    page,
  }) => {
    for (const link of await page.locator('a[target="_blank"]').all()) {
      const rel = (await link.getAttribute("rel")) ?? "";
      expect(rel.split(" ")).toEqual(
        expect.arrayContaining(["noopener", "noreferrer"]),
      );
    }
  });

  test("all external links point at the CV facts", async ({ page }) => {
    const hrefs = await page
      .locator('a[href^="http"], a[href^="mailto:"]')
      .evaluateAll((els) => els.map((a) => a.getAttribute("href")!));
    const allowed = new Set<string>([
      profile.contact.linkedin,
      profile.contact.github,
      profile.contact.medium,
      `mailto:${profile.contact.email}`,
      profile.contact.gmail,
      ...profile.articles.map((a) => a.url),
      ...profile.certifications.map((c) => c.url),
      ...profile.caseStudy.links.map((l) => l.href),
    ]);
    for (const href of hrefs) expect(allowed).toContain(href);
  });

  test("every in-page link has a target", async ({ page }) => {
    const ids = await page
      .locator('a[href^="#"]')
      .evaluateAll((els) => els.map((a) => a.getAttribute("href")!.slice(1)));
    for (const id of new Set(ids)) {
      await expect(page.locator(`[id="${id}"]`)).toHaveCount(1);
    }
  });
});

test("CV link returns a PDF with status 200", async ({ request }) => {
  const response = await request.get(profile.cvUrl);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toContain("application/pdf");
});

test.describe("Hero", () => {
  test("shows the tag, role line, intro and buttons", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const hero = section(page, "top");
    await expect(hero.locator(".open")).toHaveText(profile.hero.tag);
    // BUG-002: the badge says exactly "Open to work" and keeps its green dot.
    await expect(hero.locator(".open")).toHaveText("Open to work");
    await expect(hero.locator(".open i")).toBeVisible();
    await expect(hero.locator("[data-type]")).toHaveText(
      profile.hero.typewriter[0],
    );
    await expect(hero.getByText(profile.hero.intro)).toBeVisible();
    await expect(
      hero.getByRole("link", { name: "View my work" }),
    ).toHaveAttribute("href", "#projects");
    for (const [name, href] of [
      ["LinkedIn profile", profile.contact.linkedin],
      ["GitHub profile", profile.contact.github],
      ["Medium articles", profile.contact.medium],
    ]) {
      await expect(
        hero.getByRole("link", { name, exact: true }),
      ).toHaveAttribute("href", href);
    }
  });

  test("every photo spot shows her photo if it exists, otherwise DH", async ({
    page,
  }) => {
    await page.goto("/");
    const spots = page.locator("[data-scene] [data-ph]");
    await expect(spots).toHaveCount(2);
    if (fs.existsSync("src/assets/dulmi.jpg")) {
      for (const spot of await spots.all()) {
        const img = spot.locator("img");
        await expect(img).toHaveAttribute("src", /\.webp$/);
        await expect(img).toHaveAttribute("alt", "");
        await expect(img).toHaveAttribute("width", /\d+/);
        await expect(img).toHaveAttribute("height", /\d+/);
      }
      // The large original is never published.
      expect(fs.existsSync("public/dulmi.jpg")).toBe(false);
    } else {
      await expect(spots.locator("img")).toHaveCount(0);
      await expect(spots.locator("b")).toHaveText(["DH", "DH"]);
    }
  });

  test("badge says Open to work with the green dot and style, in both themes (BUG-002)", async ({
    page,
  }) => {
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.goto("/");
      const badge = page.locator("#top .open");
      await expect(badge).toHaveText("Open to work");
      await expect(page.locator("#top")).not.toContainText("Open to QA roles");
      const s = await badge.evaluate((el) => {
        const probe = document.createElement("div");
        probe.style.cssText = "color: var(--g); background: var(--g2)";
        document.body.append(probe);
        const p = getComputedStyle(probe);
        const dot = getComputedStyle(el.querySelector("i")!);
        const out = {
          color: getComputedStyle(el).color,
          bg: getComputedStyle(el).backgroundColor,
          dot: dot.backgroundColor,
          dotSize: [dot.width, dot.height],
          g: p.color,
          g2: p.backgroundColor,
        };
        probe.remove();
        return out;
      });
      expect(s.color).toBe(s.g);
      expect(s.bg).toBe(s.g2);
      expect(s.dot).toBe(s.g);
      expect(s.dotSize).toEqual(["8px", "8px"]);
    }
  });

  test("scene, service cards, stats bar and tagline", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const hero = section(page, "top");
    await expect(hero.locator("[data-scene]")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    await expect(hero.locator(".chipf")).toHaveText(profile.hero.chips);
    await expect(hero.locator(".svc li")).toHaveText(
      profile.hero.services.map((s) => s.label),
    );
    await expect(hero.locator(".tagline")).toHaveText(
      profile.hero.tagline.join(" · "),
    );
    await expect(
      hero.locator(".sbar").getByRole("link", { name: "Contact me" }),
    ).toHaveAttribute("href", "#contact");
    // The old radar photo frame is gone.
    await expect(page.locator("[data-photo], .orbit, .sweep")).toHaveCount(0);
  });

  test("every readable hero element fits inside the screen", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const width = page.viewportSize()!.width;
    const outside = await section(page, "top").evaluate((hero, w) => {
      return [...hero.querySelectorAll<HTMLElement>("*")]
        .filter((el) => !el.closest("[aria-hidden='true']"))
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && (r.left < -0.5 || r.right > w + 0.5);
        })
        .map((el) => el.className || el.tagName);
    }, width);
    expect(outside).toEqual([]);
  });

  test("typing never changes the height of the role line", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    const heights = await page.evaluate((words) => {
      const type = document.querySelector<HTMLElement>("[data-type]")!;
      const role = type.closest("p")!;
      const out = [];
      for (const w of ["", ...words]) {
        type.textContent = w;
        out.push(role.getBoundingClientRect().height);
      }
      return out;
    }, profile.hero.typewriter);
    expect(new Set(heights).size).toBe(1);
  });

  test("the typewriter types the next phrase", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-type]")).toHaveText(
      profile.hero.typewriter[1],
      { timeout: 8000 },
    );
  });
});

test("no layout shift while the page animates", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { cls: number };
    w.cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[]) {
        if (!entry.hadRecentInput) w.cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // Long enough for the typewriter to delete and retype a phrase.
  await page.waitForTimeout(5000);
  const cls = await page.evaluate(
    () => (window as unknown as { cls: number }).cls,
  );
  expect(cls).toBeLessThan(0.05);
});

test.describe("Hero stats bar and About", () => {
  test("stats are derived from the data and count up to the right value", async ({
    page,
  }) => {
    const { start, end } = profile.experience[0];
    expect(monthsInclusive(start, end)).toBe(6);
    const figures = keyFigures(profile);
    expect(figures.map((f) => f.value)).toEqual([6, 2, 8, 4]);
    expect(figures[0].label).toBe(
      "months as a QA Engineer Intern at MobiOS Private Limited",
    );
    expect(figures[2].label).toBe("user roles validated across 2 platforms");

    expect(figures[2].short).toEqual(["user roles", "across 2 platforms"]);

    await page.goto("/");
    const stats = page.locator("#top [data-stats] li");
    await expect(stats).toHaveCount(4);
    await stats.last().scrollIntoViewIfNeeded();
    for (const [i, f] of figures.entries()) {
      await expect(stats.nth(i).locator("b")).toHaveText(String(f.value));
      await expect(stats.nth(i).locator("span[aria-hidden]")).toHaveText(
        f.short.join(""),
      );
      await expect(stats.nth(i).locator(".sr-only")).toHaveText(f.label);
    }
    // The stats live only in the hero now.
    await expect(page.locator("[data-stats]")).toHaveCount(1);
    await expect(section(page, "about").locator("[data-stats]")).toHaveCount(0);
  });

  test("story card and the 6 facts", async ({ page }) => {
    await page.goto("/");
    const about = section(page, "about");
    await expect(about.getByText(profile.about.lead)).toBeAttached();
    await expect(about.locator(".fact")).toHaveCount(6);
    // BUG-002: the Status card says "Open to work".
    await expect(about.locator(".fact.on")).toContainText("Open to work");
    await expect(about).not.toContainText("Open to QA roles");
  });
});

test.describe("Skills tabs", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  const tabs = (page: Page) =>
    page
      .getByRole("tablist", { name: "Technical skill groups" })
      .getByRole("tab");

  test("show one group at a time, by click", async ({ page }) => {
    await expect(tabs(page)).toHaveText(profile.skills.map((g) => g.tab));
    for (const [i, group] of profile.skills.entries()) {
      await tabs(page).nth(i).click();
      await expect(tabs(page).nth(i)).toHaveAttribute("aria-selected", "true");
      const panel = page.getByRole("tabpanel");
      await expect(panel).toHaveCount(1);
      await expect(panel).toHaveAccessibleName(group.tab);
      await expect(panel.locator("li")).toHaveText(group.items);
    }
  });

  test("work with the arrow, Home and End keys", async ({ page }) => {
    const last = profile.skills.length - 1;
    await tabs(page).first().focus();
    await page.keyboard.press("ArrowRight");
    await expect(tabs(page).nth(1)).toBeFocused();
    await expect(tabs(page).nth(1)).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("End");
    await expect(tabs(page).nth(last)).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await expect(tabs(page).first()).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(tabs(page).nth(last)).toBeFocused();
    await page.keyboard.press("Home");
    await expect(tabs(page).first()).toHaveAttribute("aria-selected", "true");
    // Only the selected tab is in the Tab order; Tab moves on to the panel.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("tabpanel")).toBeFocused();
  });

  test("soft skills: 5 cards", async ({ page }) => {
    await expect(section(page, "skills").locator(".sc h4")).toHaveText(
      profile.softSkills.map((s) => s.title),
    );
  });
});

test.describe("Experience, projects, process", () => {
  test.use({ reducedMotion: "reduce" });

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("experience card", async ({ page }) => {
    const exp = section(page, "experience");
    await expect(exp.locator("h3")).toHaveText(
      "Quality Assurance Engineer Intern",
    );
    await expect(exp.locator(".org")).toHaveText("MobiOS Private Limited");
    await expect(exp.locator(".pill")).toHaveText("Sep 2025 – Feb 2026");
    await expect(exp.locator(".ticks li")).toHaveCount(6);
  });

  test("the QA case study comes first and every test case passes", async ({
    page,
  }) => {
    const cards = section(page, "projects").locator("article");
    await expect(cards.locator("h3")).toHaveText([
      "Testing my own portfolio",
      "Coupon Management System",
      "Marketplace Platform",
    ]);
    const status = page.locator("[data-testcases] [data-status]");
    await expect(status).toHaveCount(profile.caseStudy.testCases.length);
    await expect(status).toHaveText(
      profile.caseStudy.testCases.map(() => "Pass"),
    );
    const links = cards.first().getByRole("link");
    await expect(links).toHaveText([
      "Test cases (opens in a new tab)",
      "Bug reports (opens in a new tab)",
      "Code (opens in a new tab)",
    ]);
    const repo = "https://github.com/hasardulmi/dulmi-portfolio";
    await expect(links.nth(0)).toHaveAttribute(
      "href",
      `${repo}/blob/main/docs/qa/test-cases.md`,
    );
    await expect(links.nth(1)).toHaveAttribute(
      "href",
      `${repo}/blob/main/docs/qa/bug-reports.md`,
    );
    for (const link of await links.all()) {
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    // The linked files exist in the repository.
    expect(fs.existsSync("docs/qa/test-cases.md")).toBe(true);
    expect(fs.existsSync("docs/qa/bug-reports.md")).toBe(true);
  });

  test("STLC: 6 stages, all passed under reduced motion", async ({ page }) => {
    const stages = section(page, "process").locator("[data-stage]");
    await expect(stages.locator("h3")).toHaveText(
      profile.process.map((s, i) => `Stage ${i + 1}: ${s.title}`),
    );
    for (const stage of await stages.all()) {
      await expect(stage).toHaveClass(/\bon\b/);
    }
  });
});

test.describe("Education, writing, contact", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
  });

  test("education timeline, certificates and languages", async ({ page }) => {
    const edu = section(page, "education");
    await expect(edu.locator(".ev h4")).toHaveText(
      profile.education.map((e) => e.qualification),
    );
    await expect(edu.locator(".ev.now .badge")).toHaveText(
      "Final-year exams completed · 2026",
    );
    const certs = edu.locator("a.cert");
    for (const [i, c] of profile.certifications.entries()) {
      await expect(certs.nth(i)).toHaveAttribute("href", c.url);
      await expect(certs.nth(i).locator("h4")).toHaveText(c.name);
    }
    expect(
      profile.certifications.every((c) =>
        c.url.includes("linkedin.com/learning/certificates/"),
      ),
    ).toBe(true);
    await expect(edu.locator("dt")).toHaveText(["Sinhala", "English"]);
  });

  test("4 Medium articles link to the right posts", async ({ page }) => {
    const posts = section(page, "writing").locator("a.post");
    await expect(posts).toHaveCount(4);
    for (const [i, a] of profile.articles.entries()) {
      await expect(posts.nth(i)).toHaveAttribute("href", a.url);
      await expect(posts.nth(i).locator("h3")).toHaveText(a.title);
    }
  });

  test("footer text keeps its spaces", async ({ page }) => {
    // Formatting tools can silently drop spaces around inline elements.
    const text = (await page.locator("footer").innerText()).replace(
      /\s+/g,
      " ",
    );
    expect(text).toContain(
      "BSc (Hons) IT · University of Kelaniya · final exams completed",
    );
    await expect(page.locator("footer abbr")).toHaveAttribute(
      "title",
      "Information Technology",
    );
  });

  test("degree is BSc (Hons) in Information Technology everywhere", async ({
    page,
  }) => {
    await expect(section(page, "about").locator(".fact")).toContainText([
      "BSc (Hons) IT · final exams completed",
    ]);
    await expect(section(page, "education")).toContainText(
      "BSc (Hons) in Information Technology",
    );
    await expect(section(page, "education")).not.toContainText(
      "IT specialisation",
    );
    // Old names nowhere in the page, including meta tags and JSON-LD.
    const html = await page.content();
    expect(html).not.toContain("Management and Information Technology");
    expect(html).not.toMatch(/\bMIT\b/);
  });

  test("contact links", async ({ page }) => {
    const contact = section(page, "contact");
    // Email is a menu button (see email.spec.ts); the rest are links.
    await expect(
      contact.getByRole("button", { name: `Email ${profile.contact.email}` }),
    ).toBeVisible();
    const links = contact.getByRole("link");
    await expect(links).toHaveCount(3);
    for (const [i, href] of [
      profile.contact.linkedin,
      profile.contact.github,
      profile.contact.medium,
    ].entries()) {
      await expect(links.nth(i)).toHaveAttribute("href", href);
    }
  });
});

test.describe("Reduced motion and no JavaScript", () => {
  test("under reduced motion everything is visible and nothing moves", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await page.waitForTimeout(300);
    const result = await page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>("body *")];
      return {
        moving: all
          .filter((el) => getComputedStyle(el).animationName !== "none")
          .map((el) => el.className),
        hidden: [...document.querySelectorAll(".rv")]
          .filter((el) => getComputedStyle(el).opacity !== "1")
          .map((el) => el.className),
      };
    });
    expect(result.moving).toEqual([]);
    expect(result.hidden).toEqual([]);
    await expect(page.locator("[data-type]")).toHaveText(
      profile.hero.typewriter[0],
    );
  });

  test("without JavaScript all content shows and the game is hidden", async ({
    browser,
  }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    // All 4 skill groups are listed, and nothing waits for a reveal.
    for (const g of profile.skills) {
      await expect(
        page.getByRole("heading", { name: g.title, exact: true }),
      ).toBeVisible();
    }
    const hidden = await page
      .locator(".rv")
      .evaluateAll(
        (els) =>
          els.filter((el) => getComputedStyle(el).opacity !== "1").length,
      );
    expect(hidden).toBe(0);
    // The hero is complete: scene, cards, final stats and tagline.
    const hero = section(page, "top");
    await expect(hero.locator("[data-scene]")).toBeVisible();
    await expect(hero.locator(".svc li")).toHaveCount(4);
    await expect(hero.locator("[data-stats] b")).toHaveText([
      "6",
      "2",
      "8",
      "4",
    ]);
    await expect(hero.locator(".tagline")).toBeVisible();
    await expect(page.locator("[data-bug]").first()).toBeHidden();
    await expect(page.locator("[data-hunt]")).toBeHidden();
    await expect(page.getByRole("tablist")).toBeHidden();
    await context.close();
  });
});
