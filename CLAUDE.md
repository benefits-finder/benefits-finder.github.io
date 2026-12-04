# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Benefits Finder: a single-page, no-build web app that helps people facing hardship estimate which U.S. public benefits they may qualify for, then shows the documents to gather, steps to apply and official apply links. Live at https://benefits-finder.github.io.

## Build, run, deploy

- There is no build step, package manager or test suite. All HTML, CSS and JS are in `index.html`; the only external resource is Google Fonts.
- To run it locally, open `index.html` in a browser, or run `python3 -m http.server` and visit `localhost:8000`.
- To syntax-check the script, extract it and run Node: `python3 -c "import re;s=open('index.html').read();open('/tmp/app.js','w').write(re.findall(r'<script>(.*?)</script>',s,re.S)[-1])" && node --check /tmp/app.js`
- Deployment is GitHub Pages from `main` at the repository root. A push to `main` goes live in about a minute, so send changes the owner should review as a pull request instead.

## Architecture of the script in `index.html`

The whole script sits in one `{ }` block and is split into numbered sections:

1. **Reference data:** `STATE_LIST`, `NON_EXPANSION_STATES` (states that haven't expanded Medicaid), `POVERTY_LINE` (HHS guidelines with separate Alaska and Hawaii rows), `SITUATIONS` (the form's checkboxes) and `DOCUMENTS` (a shared dictionary of documents, keyed by name).
2. **Helpers:** every income test is expressed as a percent of the poverty line via `getPercentOfPovertyLine(answers)` and `getMonthlyLimit(answers, percent)`.
3. **`PROGRAMS` array:** each program has `check(answers)` returning `{status: "likely" | "maybe" | "no", reason}`. It also has `documents` (keys into `DOCUMENTS`, so the combined checklist can remove duplicates), `steps` and `applyLink`. An optional `californiaLink` and `californiaName` swap in California-specific portals when the state is CA.
4. **Answers:** `readAnswers()` turns the form into one flat object whose keys match the `SITUATIONS` ids. Answers and ticked documents persist only in `localStorage`.
5. **Rendering:** `renderResults()` re-runs every `check()` on each form `input` event and redraws the results.
6. **Event handlers** for the form, clear, copy and document checkboxes.

To add a program, add one object to `PROGRAMS`. A new form question needs a new `SITUATIONS` entry, and a new document needs a new `DOCUMENTS` key.

## Rules for this project

- **Privacy:** never add network calls, analytics or anything that sends user answers off the device. Results must stay labelled as estimates, not eligibility decisions.
- **Readable code (the owner's standing preference):** use intuitive variable names, a comment on each logical block, and no unnecessary nesting (prefer early returns in `check()`). Keep it as one file with no frameworks or build tools.
- **Yearly figures:**
  - Each January, update `POVERTY_LINE` from the HHS poverty guidelines and the SSI amounts in the SSI program text from SSA.
  - Each October, update the SNAP numbers in the SNAP program text and `check()` (the max allotments, the $3,000 / $4,750 asset limits) from USDA.
  - Keep the year labels and source links in the footer in step with these figures.
- **Approximate thresholds:** the TANF, housing, LIHEAP and EITC thresholds are deliberate approximations, so they return "maybe" rather than "likely". Only link to official government application portals.
