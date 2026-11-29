# Bug Reports: Dulmi Hettiarachchi Portfolio Website

| Item | Details |
|---|---|
| Live site | https://dulmi-portfolio.vercel.app |
| Reported by | Dulmi Hettiarachchi |
| Test cases | [test-cases.md](test-cases.md) |
| Excel version | [Download Final_Bug_report.xlsx](Final_Bug_report.xlsx) |

**Status values:** Open · In progress · Fixed · Retested – Closed
**Severity:** Critical · High · Medium · Low

## Bug summary

| Bug ID | Title | Found in test | Severity | Priority | Status |
|---|---|---|---|---|---|
| [BUG-001](#bug-001) | "All 5 bugs found!" message shows in the corner instead of the middle of the screen | TC_161 | Medium | Medium | Open |
| [BUG-002](#bug-002) | Hero badge says "Open to QA roles · available now" instead of "Open to work" | TC_013 | Low | Medium | Open |
| [BUG-003](#bug-003) | No message is shown when "Open email app" is clicked on a device without an email app | TC_030 | Low | Medium | Open |

---

## BUG-001

**"All 5 bugs found!" message shows in the corner instead of the middle of the screen**

| Field | Details |
|---|---|
| Date found |  |
| Found in test | TC_161 |
| Environment | Chrome, Windows, 1280px, https://dulmi-portfolio.vercel.app |
| Severity | Medium |
| Priority | Medium |
| Status | Open |

**Steps to reproduce**
1. Open the site and refresh the page (counter shows 0/5)
2. Find and click the bugs in the Hero, Skills, Process, Education and Writing sections
3. Look at where the finish message appears

**Expected result**
The "All 5 bugs found!" message appears in the middle of the screen with confetti.

**Actual result**
The message appears in the corner of the screen.

**Screenshot**
![BUG-001](screenshots/BUG-001.png)

**Fix and retest**
Fixed in commit:
Retest date:
Retest result:

---

## BUG-002

**Hero badge says "Open to QA roles · available now" instead of "Open to work"**

| Field | Details |
|---|---|
| Date found |  |
| Found in test | TC_013 |
| Environment | Chrome, Windows, 1280px, https://dulmi-portfolio.vercel.app |
| Severity | Low |
| Priority | Medium |
| Status | Open |

**Steps to reproduce**
1. Open the site
2. Look at the badge above the name in the hero section

**Expected result**
The badge says "Open to work".

**Actual result**
The badge says "Open to QA roles · available now".

**Screenshot**
![BUG-002](screenshots/BUG-002.png)

**Fix and retest**
Fixed in commit:
Retest date:
Retest result:

---

## BUG-003

**No message is shown when "Open email app" is clicked on a device without an email app**

| Field | Details |
|---|---|
| Date found |  |
| Found in test | TC_030 |
| Environment | Chrome, Windows, 1280px, no email app set up |
| Severity | Low |
| Priority | Medium |
| Type | Usability / enhancement |
| Status | Open |

**Steps to reproduce**
1. Open the site
2. Click the Email icon in the hero section
3. Click "Open email app"

**Expected result**
Within about 2 seconds, a message appears: "No email app opened? Use 'Open in Gmail' or 'Copy email address' instead."

**Actual result**
Nothing happens and no message is shown. The user does not know what went wrong.

**Note**
A website cannot detect whether an email app is installed. The fix shows the message when the browser window keeps focus for about 2 seconds after the click, which means no email app opened.

**Screenshot**
![BUG-003](screenshots/BUG-003.png)

**Fix and retest**
Fixed in commit:
Retest date:
Retest result:
