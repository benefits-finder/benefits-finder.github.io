# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Benefits Finder: a single-page, no-build web app that helps people facing hardship estimate which U.S. public benefits they may qualify for, then shows the documents to gather, steps to apply and official apply links. Live at https://benefits-finder.github.io.

## Build, run, deploy

- There is no build step or package manager. All HTML, CSS and JS are in `index.html`. The only other file the page loads is its font, `fonts/nunito-latin.woff2` (Nunito, OFL license in `fonts/OFL.txt`), served from this site so no outside server sees visitors. Don't load anything from another domain. The one exception is `vendor/tesseract/` (self-hosted Tesseract.js for reading notice photos on the device, also from this site, loaded only when someone picks a photo; see its README).
- Run the household tests with `node tests/run-tests.js` (no install). It loads the code between `// ===== LOGIC START` and `// ===== LOGIC END` in `index.html`, so keep all eligibility logic (data, calculators, `PROGRAMS`, `getUrgentActions`) between those markers and free of DOM access. The runner has no filter flag: to focus on one case, temporarily trim `TEST_CASES` or `NUMBER_CASES` locally. Add a test case for every rule change or bug fix. GitHub Actions runs the tests on each push and pull request, and checks all links weekly (`.github/workflows/`).
- To run it locally, open `index.html` in a browser, or run `python3 -m http.server` and visit `localhost:8000`.
- To syntax-check the script, extract it and run Node: `python3 -c "import re;s=open('index.html').read();open('/tmp/app.js','w').write(re.findall(r'<script>(.*?)</script>',s,re.S)[-1])" && node --check /tmp/app.js`
- Deployment is GitHub Pages from `main` at the repository root. A push to `main` goes live in about a minute, so send changes the owner should review as a pull request instead. Don't add commits to a PR the owner may be merging; open a new PR for anything that lands after a merge. Browsers cache the page for up to 10 minutes, so check the "pages build and deployment" Actions run rather than the live page.
- To screenshot a screen, use headless Chrome (`google-chrome --headless=new --screenshot=out.png file://...`) on a copy of `index.html` that seeds `sessionStorage` key `benefitsFinderAnswers.v3` with a `screen` number; add `data-theme="dark"` to `<html>` to check dark mode.

## Architecture of the script in `index.html`

The whole script sits in one `{ }` block and is split into numbered sections:

1. **Reference data:** `POVERTY_LINE` (HHS, with Alaska and Hawaii rows), `SNAP_RULES`, `SSI_RULES`, `EITC_TABLE`, `NON_EXPANSION_STATES`, `SITUATIONS` (the form's checkboxes) and `DOCUMENTS` (a shared dictionary of documents, keyed by name).
2. **Helpers:** `addDerivedValues()` adds `childCount`, `monthlyIncome` (work plus other income) and a corrected `householdSize`. Income tests use `getPercentOfPovertyLine()` and `getMonthlyLimit()`.
3. **Calculators:** `calculateSnap()` (net income after deductions, then the benefit amount), `qualifiesForExpeditedSnap()`, `calculateSsi()` and `calculateEitc()`.
4. **`PROGRAMS` array:** each program's `check(answers)` returns `{status: "likely" | "maybe" | "no", reason, estimate, monthlyValue}`. Each also has an optional `personStep` (one next step with a real person and a tap-to-call number, shown above the links; `getPersonStep()` falls back to 211), `priority` (1 = food, health or income; 2 = bills, housing, taxes; 3 = small extras), `speedRank` (1 = days to 4 = months or years), `timing`, `documents` (keys into `DOCUMENTS`), `steps` and `applyLink`, plus an optional `californiaLink` and `californiaName`. Results are sorted likely first, then `priority`, `speedRank` and `monthlyValue`; the top 3 show as "Where to start" and the rest fold away.
5. **`getUrgentActions()`:** the "Do these first" box at the top of the results (expedited SNAP, shelter, eviction, shut-offs, unemployment).
5b. **Letter helper:** `NOTICE_TYPES` (plain-language meaning and steps per kind of letter), `APPEAL_RULES` (deadlines and how to appeal per program, with California names and the CDSS state hearing office) and `getLetterGuidance()`. `buildAppealRequest()` drafts a hearing request the person can copy. It is rule-based on purpose: no AI or network calls, so letter details never leave the device.
5c. **`LOCAL_HELP` / `getLocalHelp()`:** links to official or national locators (food banks, 211, HRSA health centers, FindTreatment, HUD, legal aid), reordered by urgent answers. Deliberately no embedded map, since map services would receive the person's location.
5e. **Housing notice helper (California first), PAUSED:** `HOUSING_HELPER_IS_ON` is `false` until a tenant lawyer or legal aid office has reviewed the helper (owner's decision, December 24, 2026). While it's off, screen 8 shows only `getHousingHelp()` links to free legal help. Don't turn it on without the owner's go-ahead. `HOUSING_NOTICES` (3-day, 30/60/90-day, court papers, sheriff's notice, late-rent letter, lockout, denied rent help), `CALIFORNIA_COURT_HOLIDAYS`, `addCourtDays()` / `addCalendarDays()` and `getHousingGuidance()`. Key dates come only from these tested rules (CCP 1161, 1167, 12/12a), are shown only for California, always say "confirm with legal aid", and return no date rather than guess (outside the holiday list's years or on uncertain holidays). `matchNoticeFromText()` and `findDatesInText()` read OCR text; spotted dates are shown for checking, never turned into deadlines. Nothing on this screen is saved.
5d. **Spanish (`SPANISH`, `t()`):** the whole site is in English and Spanish. `SPANISH` maps each exact English text to its Spanish; `t(english, {placeholders})` returns the active language. Logic and render code wrap text in `t()`; text from the data tables (program names, steps, `DOCUMENTS`, `NOTICE_TYPES`, `LOCAL_HELP`, appeal rules) is translated where it is shown; static HTML is marked `data-i18n` and swapped by `translateStaticText()`. The language button sits in the top bar; the first visit follows the browser language and the choice is kept in `localStorage` (`benefitsFinderLanguage`). Use respectful "usted" Spanish.
6. **The page itself (outside the markers):** a step-by-step guide. Screens are `<section class="screen" data-screen="N">` (0 welcome, 1 urgent needs, 2 household, 3 money in, 4 money out (optional), 5 other situations, 6 results, 7 letter helper, opened from any `[data-open-letter]` button, 8 housing notice helper, opened from any `[data-open-housing]` button, 9 "Bring this to your appointment" page, opened from any `[data-open-appointment]` button and built by `buildAppointmentList()`, with a print stylesheet), switched by `showScreen()`. Each `SITUATIONS` entry has a group (`urgent` or `about`) that decides which screen shows it. `readAnswers()` reads the form, answers and the current screen persist only in `sessionStorage` (cleared when the tab closes, for shared computers; old `localStorage` copies are removed on load), and `renderResults()` draws the results screen.

To add a program, add one object to `PROGRAMS`. A new question needs a form field plus a `NUMBER_FIELDS` or `SITUATIONS` entry; a new document needs a `DOCUMENTS` key.

## Rules for this project

- **Privacy:** never add network calls, analytics or anything that sends user answers off the device. Results must stay labelled as estimates, not eligibility decisions.
- **Colours:** light mode is warm white with calm teal. The owner prefers the cool dark-mode palette (`#1a1b1f` ground, light teal accents); a warm brown dark mode was tried and reverted.
- **Practical tone:** write directly, at about a high school reading level. Say what to do and why; no pep talk, no reassurance about feelings, nothing that talks down to people. Use "received", not "got", for letters and notices. Users may be overwhelmed, so keep one small question group per screen and keep secondary detail folded away by default.
- **Readable code (the owner's standing preference):** use intuitive variable names, a comment on each logical block, and no unnecessary nesting (prefer early returns in `check()`). Keep it as one file with no frameworks or build tools.
- **Every new piece of text needs Spanish:** wrap it in `t()` (or mark static HTML `data-i18n`) and add a `SPANISH` entry with the same `{placeholders}`. The tests fail and print the missing entries otherwise. Changing English text (including the footer's year labels) means updating its `SPANISH` key too.
- **Yearly figures:**
  - Each January, update `POVERTY_LINE` from the HHS poverty guidelines and `SSI_RULES` from SSA.
  - Each January, also update `EITC_TABLE` from the IRS revenue procedure for that tax year.
  - Each January, also update `CALIFORNIA_TAX_CREDITS` from the FTB CalEITC page once the new tax year's amounts are posted.
  - Each June, update `CALIFORNIA_LIFELINE` from the CPUC LifeLine page. On July 1, 2027, change `MEDI_CAL_SAVINGS_LIMIT_65_PLUS` to $21,000 and trim its reason text.
  - Each October, update `SNAP_RULES` from USDA's cost-of-living memo.
  - Each December, add next year's `CALIFORNIA_COURT_HOLIDAYS` from the California superior courts' holiday calendars (only days the courts agree on), and extend the year range in its "can't count" message.
  - Keep the year labels and source links in the footer in step with these figures.
- **Approximate thresholds:** the TANF, housing, LIHEAP and EITC thresholds are deliberate approximations, so they return "maybe" rather than "likely". Only link to official government application portals.
