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
| [BUG-001](#bug-001) | "All 5 bugs found!" message shows in the corner instead of the middle of the screen | TC_161 | Medium | Medium | Closed |
| [BUG-002](#bug-002) | Hero badge says "Open to QA roles · available now" instead of "Open to work" | TC_013 | Low | Medium | Closed |
| [BUG-003](#bug-003) | No message is shown when "Open email app" is clicked on a device without an email app | TC_030 | Low | Medium | Closed |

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
| Status | Closed |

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
Fixed in commit: 829e164  
Retest date: 2026-11-29  
Retest result: Pass. The "All 5 bugs found!" message now appears in the middle of the screen with confetti.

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
| Status | Closed |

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
Fixed in commit: 34b6a3e  
Retest date: 2026-11-29  
Retest result: Pass. The badge above the name now says "Open to work" with the green dot.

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
| Status | Closed |

**Steps to reproduce**
1. Open the site
2. Click the Email icon in the hero section
3. Click "Open email app"

**Expected result**
An error message is shown telling the user that no email app was found on the device.

**Actual result**
Nothing happens and no error message is shown. The user does not know what went wrong.

**Note**
A website cannot directly check whether an email app is installed. The fix shows a short note for about 8 seconds every time "Open email app" is clicked, telling the user to use "Open in Gmail" or "Copy email address" if no email app opened.

**Screenshot**
![BUG-003](screenshots/BUG-003.png)

**Fix and retest**
Fixed in commit: 81bc5dc  
Retest date: 2026-11-29  
Retest result: Pass. After clicking "Open email app", a note is shown telling the user to use "Open in Gmail" or "Copy email address" if no email app opened.
