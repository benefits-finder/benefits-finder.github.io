// Household tests for the Benefits Finder.
// Run with: node tests/run-tests.js   (no install needed)
// Loads the program rules from index.html (between LOGIC START and LOGIC END)
// and checks each example household against the answers we expect.

const fs = require("fs");
const path = require("path");

/* ---------- 1. Load the rules out of index.html ---------- */
const pageText = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const logicText = pageText.slice(pageText.indexOf("// ===== LOGIC START"), pageText.indexOf("// ===== LOGIC END"));
const exportedNames = "PROGRAMS, addDerivedValues, calculateSnap, calculateEitc, calculateSsi, getUrgentActions, getLetterGuidance, buildAppealRequest, getLocalHelp, " +
  "setLanguage, missingTranslations, SPANISH, DOCUMENTS, SITUATIONS, NOTICE_TYPES, LOCAL_HELP, " +
  "HOUSING_NOTICES, HOUSING_HELP, HOUSING_SOURCES, HOUSING_CHECKLIST_START, HOUSING_CHECKLIST_END, CALIFORNIA_COURT_HOLIDAYS, " +
  "HOUSING_HELPER_IS_ON, getHousingHelp, addCourtDays, addCalendarDays, getHousingGuidance, matchNoticeFromText, findDatesInText, getPersonStep, buildAppointmentList, findMatches";
const rules = new Function(logicText + "; return { " + exportedNames + " };")();

/* ---------- 2. Build a full answers object from a short description ---------- */
const BLANK_ANSWERS = {
  state: "CA", householdSize: 1, childrenUnder5: 0, children5to13: 0, children14to18: 0,
  workIncome: 0, otherIncome: 0, savings: 0,
  housingCost: 0, utilityCost: 0, childCareCost: 0, medicalCost: 0,
  noFoodNow: false, isHomeless: false, facingEviction: false, behindOnUtilities: false,
  isPregnant: false, hasSenior: false, hasAge65: false, hasDisability: false, isMarried: false,
  lostJob: false, noHealthInsurance: false
};
function makeAnswers(overrides) {
  return rules.addDerivedValues({ ...BLANK_ANSWERS, ...overrides });
}
const EVERY_BOX = { noFoodNow: true, isHomeless: true, facingEviction: true, behindOnUtilities: true, isPregnant: true, hasSenior: true, hasAge65: true, hasDisability: true, lostJob: true, noHealthInsurance: true, childrenUnder5: 1, children5to13: 1, householdSize: 3 };

/* ---------- 3. Example households and what we expect ----------
   expect: { programId: "likely" | "maybe" | "no" }  (programs not listed aren't checked)
   onlyMatches: exact list of programs allowed to show (any status)            */
const TEST_CASES = [
  { name: "Millionaire with disability in CA matches nothing",
    answers: { workIncome: 1e6, savings: 1e6, hasDisability: true }, onlyMatches: [] },
  { name: "Millionaire with every box ticked in TX: only unemployment",
    answers: { ...EVERY_BOX, state: "TX", workIncome: 1e6, savings: 1e6 }, onlyMatches: ["unemployment"] },
  { name: "Millionaire with every box ticked in CA: unemployment + universal school meals",
    answers: { ...EVERY_BOX, workIncome: 1e6, savings: 1e6 }, onlyMatches: ["unemployment", "schoolMeals"] },
  { name: "Texas single at 130.4% of the poverty line is over SNAP's 130% gross limit",
    answers: { state: "TX", workIncome: 15960 / 12 * 1.304 }, expect: { snap: "maybe" } },
  // SSI: the checkbox is 60+, but SSI's age rule is 65+, so age alone gives "maybe"; disability gives "likely"
  { name: "Age 60 to 64 only, no income: no SSI", answers: { hasSenior: true }, expect: { ssi: "no" } },
  { name: "Age 65+, no income: SSI likely", answers: { hasAge65: true }, expect: { ssi: "likely" } },
  { name: "Age 65+ still gets SNAP's senior rules (no gross income test)",
    answers: { state: "TX", otherIncome: 1860, hasAge65: true, housingCost: 1200, utilityCost: 200, medicalCost: 300 }, expect: { snap: "likely" } },
  { name: "Disability, no income: SSI likely", answers: { hasDisability: true }, expect: { ssi: "likely" } },
  { name: "Zero income single adult in CA",
    answers: {}, expect: { snap: "likely", medicaid: "likely", lifeline: "likely", eitc: "no", ssi: "no" } },
  { name: "Alaska's higher poverty line: $2,000 single is under 130%",
    answers: { state: "AK", workIncome: 2000 }, expect: { snap: "likely" } },
  { name: "Texas $2,000 single: over 130%, under 200% gives possibly",
    answers: { state: "TX", workIncome: 2000 }, expect: { snap: "maybe" } },
  { name: "CA CalFresh 200% rule: $2,500 single",
    answers: { workIncome: 2500 }, expect: { snap: "likely" } },
  { name: "Above 200% in CA: no SNAP",
    answers: { workIncome: 2800 }, expect: { snap: "no" } },
  { name: "Non-expansion state adult at 113%: no Medicaid",
    answers: { state: "TX", workIncome: 1500 }, expect: { medicaid: "no" } },
  { name: "Non-expansion state with a child: child coverage likely",
    answers: { state: "TX", workIncome: 1500, householdSize: 2, children5to13: 1 }, expect: { medicaid: "likely", schoolMeals: "likely" } },
  { name: "Expansion state adult at 113%: Medicaid likely",
    answers: { workIncome: 1500 }, expect: { medicaid: "likely" } },
  { name: "Senior in TX at 140% with high rent and medical costs: SNAP via net income",
    answers: { state: "TX", otherIncome: 1860, hasSenior: true, housingCost: 1200, utilityCost: 200, medicalCost: 300 }, expect: { snap: "likely" } },
  { name: "Senior/disabled shortcut stops at 250%",
    answers: { state: "TX", otherIncome: 4000, hasDisability: true }, expect: { snap: "no", medicaid: "no" } },
  { name: "Marketplace above 400%: no",
    answers: { workIncome: 6000, noHealthInsurance: true }, expect: { marketplace: "no" } },
  { name: "Marketplace at 200%: likely",
    answers: { workIncome: 2660, noHealthInsurance: true }, expect: { marketplace: "likely", medicaid: "no" } },
  { name: "WIC needs a young child or pregnancy",
    answers: { workIncome: 1000 }, expect: { wic: "no" } },
  { name: "WIC with a toddler at low income",
    answers: { workIncome: 1500, householdSize: 2, childrenUnder5: 1 }, expect: { wic: "likely" } },
  { name: "SSI: disabled adult with no income and little savings",
    answers: { hasDisability: true, savings: 500 }, expect: { ssi: "likely" } },
  { name: "SSI: savings far over limit",
    answers: { hasDisability: true, savings: 50000 }, expect: { ssi: "no" } },
  { name: "Unemployment ignores income",
    answers: { lostJob: true, otherIncome: 3000 }, expect: { unemployment: "likely" } },
  { name: "Housing crisis still has an income ceiling",
    answers: { facingEviction: true, workIncome: 8000 }, expect: { housing: "no" } },
  { name: "CalEITC for a low-wage worker in California",
    answers: { workIncome: 1500, householdSize: 2, childrenUnder5: 1 }, expect: { caleitc: "likely", eitc: "maybe" } },   // EITC is an estimate, so "maybe"
  { name: "No CalEITC above California's pay limit",
    answers: { workIncome: 3000 }, expect: { caleitc: "no" } },
  { name: "No CalEITC outside California",
    answers: { state: "TX", workIncome: 1500 }, expect: { caleitc: "no" } },
  { name: "65+ living alone in CA under the savings limit: Medi-Cal likely",
    answers: { hasAge65: true, otherIncome: 1200, savings: 5000 }, expect: { medicaid: "likely" } },
  { name: "65+ living alone in CA with $500,000 saved: Medi-Cal only maybe",
    answers: { hasAge65: true, otherIncome: 1200, savings: 500000 }, expect: { medicaid: "maybe" } },
  { name: "65+ living alone in New York: the adult group stops at 64, so maybe",
    answers: { state: "NY", hasAge65: true, otherIncome: 1200 }, expect: { medicaid: "maybe" } },
  { name: "65+ living alone without insurance: Marketplace only maybe (Medicare age)",
    answers: { state: "TX", hasAge65: true, otherIncome: 1500, noHealthInsurance: true }, expect: { marketplace: "maybe" } },
  { name: "California LifeLine has a higher income limit ($24,600 a year for one)",
    answers: { workIncome: 2050 }, expect: { lifeline: "likely" } },
  { name: "Just over California LifeLine's limit",
    answers: { workIncome: 2051 }, expect: { lifeline: "no" } },
  { name: "Texas at the same pay is over federal Lifeline's 135% limit",
    answers: { state: "TX", workIncome: 2050 }, expect: { lifeline: "no" } },
  { name: "CalEITC at the 2026 pay limit ($34,050 a year)",
    answers: { workIncome: 34050 / 12 }, expect: { caleitc: "likely" } },
  { name: "Housing crisis at low income",
    answers: { facingEviction: true, workIncome: 1500 }, expect: { housing: "likely" } }
];

/* ---------- 4. Exact-number checks for the calculators ---------- */
const NUMBER_CASES = [
  // Household size: never smaller than the adults and children listed
  { name: "Married with 2 children is at least 4 people", actual: () => makeAnswers({ isMarried: true, children5to13: 2 }).householdSize, expected: 4 },
  { name: "Married is at least 2 people", actual: () => makeAnswers({ isMarried: true }).householdSize, expected: 2 },
  { name: "Single parent of 1 is at least 2 people", actual: () => makeAnswers({ children5to13: 1 }).householdSize, expected: 2 },
  // CalEITC 2026 maximums for 1 child, plus the young child credit
  { name: "CalEITC 2026 maximums", actual: () => rules.PROGRAMS.find(program => program.id === "caleitc").check(makeAnswers({ workIncome: 1500, childrenUnder5: 1 })).estimate, expected: "Up to $2,088 a year, plus up to $1,229 for your young child, at tax time" },
  // SNAP, 1 person, $0 income: maximum benefit
  { name: "SNAP max benefit, 1 person", actual: () => rules.calculateSnap(makeAnswers({})).monthlyBenefit, expected: 306 },
  // SNAP, 4 people, $0 income: maximum benefit
  { name: "SNAP max benefit, 4 people", actual: () => rules.calculateSnap(makeAnswers({ householdSize: 4 })).monthlyBenefit, expected: 1023 },
  // EITC, 1 child, $13,020/yr earned (end of phase-in, before phase-out): max credit
  { name: "EITC max, 1 child", actual: () => rules.calculateEitc(makeAnswers({ workIncome: 13020 / 12, children5to13: 1, householdSize: 2 })), expected: 4427 },
  // EITC, no children, earning well above the phase-out end: zero
  { name: "EITC zero above phase-out", actual: () => rules.calculateEitc(makeAnswers({ workIncome: 2000 })), expected: 0 },
  // SSI, no income: full individual payment (2027 federal amount, effective January 2027)
  { name: "SSI full payment, 2027", actual: () => rules.calculateSsi(makeAnswers({ hasDisability: true })), expected: 1029 },
  // SSI, married couple with no income: full couple payment (2027)
  { name: "SSI full couple payment, 2027", actual: () => rules.calculateSsi(makeAnswers({ hasDisability: true, isMarried: true, householdSize: 2 })), expected: 1544 }
];

/* ---------- 4b. Link checks ---------- */
const snapProgram = rules.PROGRAMS.find(program => program.id === "snap");
const LINK_CASES = [
  // CalFresh applications go to BenefitsCal; GetCalFresh is help-only since June 2025
  { name: "CalFresh applies through BenefitsCal", actual: () => snapProgram.californiaLink, expected: "https://benefitscal.com" },
  { name: "GetCalFresh offered as free help", actual: () => snapProgram.californiaHelp.link, expected: "https://www.getcalfresh.org" },
  // HHS's family-assistance office moved from acf.hhs.gov to acf.gov
  { name: "LIHEAP and TANF links use acf.gov", actual: () => rules.PROGRAMS.filter(program => program.applyLink.includes("acf.hhs.gov")).length, expected: 0 }
];

/* ---------- 4c. Letter helper checks ---------- */
const LETTER_CASES = [
  // Requests for documents can't be appealed; they just need answering
  { name: "Document request has no appeal box", actual: () => rules.getLetterGuidance("needInfo", "snap", "CA").appeal, expected: null },
  // California CalFresh denials go to the CDSS state hearing office
  { name: "CA CalFresh denial uses state hearing link", actual: () => rules.getLetterGuidance("denied", "snap", "CA").appeal.link, expected: "https://www.cdss.ca.gov/hearingrequests" },
  { name: "CA uses the name CalFresh", actual: () => rules.getLetterGuidance("denied", "snap", "CA").appeal.programName, expected: "CalFresh" },
  // Outside California, SNAP appeals point to free legal help
  { name: "Texas SNAP denial points to legal aid", actual: () => rules.getLetterGuidance("denied", "snap", "TX").appeal.link, expected: "https://www.lawhelp.org" },
  // SSI's first appeal step is reconsideration, wherever you live
  { name: "SSI appeal goes to Social Security", actual: () => rules.getLetterGuidance("reduced", "ssi", "CA").appeal.link, expected: "https://www.ssa.gov/apply/appeal-decision-we-made" },
  { name: "CA unemployment appeal goes to EDD", actual: () => rules.getLetterGuidance("denied", "unemployment", "CA").appeal.link, expected: "https://edd.ca.gov/en/unemployment/appeals/" },
  // The drafted request uses the right words and the person's details
  { name: "SSI request asks for reconsideration",
    actual: () => rules.buildAppealRequest(rules.getLetterGuidance("denied", "ssi", "TX").appeal, "May 1", "I am disabled.").startsWith("I want reconsideration about the SSI notice dated May 1. I disagree because I am disabled."), expected: true }
];

/* ---------- 4c2. "For today" box: no promises a household can't get ---------- */
const urgentText = overrides => rules.getUrgentActions(makeAnswers(overrides)).join(" ");
const URGENT_CASES = [
  // Ticking "no food" with a high income points to food banks, not expedited SNAP
  { name: "High income + no food: no expedited SNAP", actual: () => urgentText({ noFoodNow: true, workIncome: 1e6, savings: 1e6 }).includes("expedited SNAP"), expected: false },
  { name: "High income + no food: food bank step instead", actual: () => urgentText({ noFoodNow: true, workIncome: 1e6, savings: 1e6 }).includes("Get food today"), expected: true },
  // Rent above income triggers expedited SNAP only when SNAP could apply
  { name: "Texas $5,000/month with $6,000 rent: no expedited SNAP", actual: () => urgentText({ state: "TX", workIncome: 5000, housingCost: 6000 }).includes("expedited SNAP"), expected: false },
  { name: "Zero income + no food: expedited SNAP", actual: () => urgentText({ noFoodNow: true }).includes("expedited SNAP"), expected: true },
  { name: "California: expedited food benefits within 3 days", actual: () => urgentText({ noFoodNow: true }).includes("within 3 days"), expected: true },
  { name: "Other states: expedited food benefits within 7 days", actual: () => urgentText({ noFoodNow: true, state: "TX" }).includes("within 7 days"), expected: true },
  // Utility step: LIHEAP only when income could fit
  { name: "High income behind on bills: no LIHEAP", actual: () => urgentText({ behindOnUtilities: true, workIncome: 1e6 }).includes("LIHEAP"), expected: false },
  { name: "Low income behind on bills: LIHEAP", actual: () => urgentText({ behindOnUtilities: true }).includes("LIHEAP"), expected: true }
];
const APPEAL_KEEP_CASES = [
  // Asking to keep benefits only makes sense when they're being cut or taken back
  { name: "Denial request doesn't ask to keep benefits",
    actual: () => rules.buildAppealRequest(rules.getLetterGuidance("denied", "snap", "CA").appeal, "", "").includes("keep my benefits"), expected: false },
  { name: "Cut request asks to keep benefits",
    actual: () => rules.buildAppealRequest(rules.getLetterGuidance("reduced", "snap", "CA").appeal, "", "").includes("keep my benefits"), expected: true }
];

/* ---------- 4c3. Work rules (H.R. 1) shown with SNAP and Medicaid ---------- */
const reasonFor = (programId, overrides) => rules.PROGRAMS.find(program => program.id === programId).check(makeAnswers(overrides)).reason || "";
const WORK_RULE_CASES = [
  { name: "Single adult sees the SNAP work rule", actual: () => reasonFor("snap", {}).includes("3 months in 3 years"), expected: true },
  { name: "Disabled adult doesn't see the SNAP work rule", actual: () => reasonFor("snap", { hasDisability: true }).includes("3 months in 3 years"), expected: false },
  { name: "Parent of a baby doesn't see the SNAP work rule", actual: () => reasonFor("snap", { householdSize: 2, childrenUnder5: 1 }).includes("3 months in 3 years"), expected: false },
  { name: "Adult with no work pay sees the Medicaid work rule", actual: () => reasonFor("medicaid", {}).includes("80 hours a month"), expected: true },
  { name: "Adult earning $600/month doesn't see the Medicaid work rule", actual: () => reasonFor("medicaid", { workIncome: 600 }).includes("80 hours a month"), expected: false },
  { name: "Parent of a 10-year-old doesn't see either work rule",
    actual: () => reasonFor("snap", { householdSize: 2, children5to13: 1 }).includes("3 months in 3 years") || reasonFor("medicaid", { householdSize: 2, children5to13: 1 }).includes("80 hours a month"), expected: false },
  { name: "Parent of a 15-year-old sees the SNAP work rule", actual: () => reasonFor("snap", { householdSize: 2, children14to18: 1 }).includes("3 months in 3 years"), expected: true },
  { name: "Person 65+ living alone doesn't see the SNAP work rule", actual: () => reasonFor("snap", { hasAge65: true }).includes("3 months in 3 years"), expected: false },
  { name: "Teenagers still count for school meals", actual: () => rules.PROGRAMS.find(program => program.id === "schoolMeals").check(makeAnswers({ state: "TX", householdSize: 2, children14to18: 1 })).status, expected: "likely" },
  { name: "Non-expansion state: no Medicaid work rule", actual: () => reasonFor("medicaid", { state: "TX", householdSize: 2, children5to13: 1 }).includes("80 hours a month"), expected: false }
];

/* ---------- 4c4. Privacy: the page loads nothing from another site ---------- */
const PRIVACY_CASES = [
  { name: "No outside stylesheets, scripts, fonts or images",
    actual: () => /<(link|script|img|iframe)\b[^>]*\b(href|src)="https?:|@import|url\(["']?https?:/i.test(pageText.slice(0, pageText.indexOf("<script>"))), expected: false },
  { name: "No network calls in the script", actual: () => /\b(fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource)\s*\(/.test(pageText), expected: false },
  // Photo reading loads its library, engine and language data from this site's vendor folder only
  { name: "Photo reading loads only from this site", actual: () => /const OCR_FOLDER = new URL\("vendor\/tesseract\/", document\.baseURI\)/.test(pageText) && !/jsdelivr|unpkg|cdnjs/.test(pageText), expected: true }
];

/* ---------- 4c5. A person to talk to on every result, and the appointment page ---------- */
const programById = id => rules.PROGRAMS.find(program => program.id === id);
const appointmentFor = overrides => rules.buildAppointmentList(makeAnswers(overrides));
const lowWageParentInCA = { workIncome: 1500, householdSize: 2, childrenUnder5: 1 };
const resultsScreenHtml = pageText.slice(pageText.indexOf('data-screen="6"'), pageText.indexOf('data-screen="7"'));
const PERSON_STEP_CASES = [
  // Every program has a step with a person and a number to tap
  { name: "Every program has a person step with a phone number", actual: () => rules.PROGRAMS.every(program => rules.getPersonStep(program).text && rules.getPersonStep(program).phone), expected: true },
  { name: "SSI: call Social Security's national number", actual: () => rules.getPersonStep(programById("ssi")).phoneLabel, expected: "1-800-772-1213" },
  { name: "SSI: tap-to-call uses the full number", actual: () => rules.getPersonStep(programById("ssi")).phone, expected: "+18007721213" },
  { name: "EITC: call 211 for free tax prep", actual: () => rules.getPersonStep(programById("eitc")).text, expected: "Call 211 for free tax-prep help near you." },
  { name: "CalEITC: call 211 for free tax prep", actual: () => rules.getPersonStep(programById("caleitc")).text, expected: "Call 211 for free tax-prep help near you." },
  { name: "SNAP: apply online or call 211", actual: () => rules.getPersonStep(programById("snap")).text, expected: "Apply online, or call 211 and ask for help applying." },
  { name: "Other programs fall back to 211", actual: () => rules.getPersonStep(programById("wic")).phone, expected: "211" },
  { name: "Results screen has a tap-to-call 211 link", actual: () => resultsScreenHtml.includes('href="tel:211"'), expected: true },
  // Appointment page: likely programs first, maybes to ask about, papers for the likely ones
  { name: "Appointment list: likely programs only in the main list", actual: () => appointmentFor(lowWageParentInCA).mainMatches.every(match => match.result.status === "likely"), expected: true },
  { name: "Appointment list: CalEITC is on it", actual: () => appointmentFor(lowWageParentInCA).mainMatches.some(match => match.program.id === "caleitc"), expected: true },
  { name: "Appointment list: federal EITC (a maybe) goes under 'also ask about'", actual: () => appointmentFor(lowWageParentInCA).askAboutMatches.some(match => match.program.id === "eitc"), expected: true },
  { name: "Appointment list: tax forms are in the papers to bring", actual: () => appointmentFor(lowWageParentInCA).documentKeys.includes("taxForms"), expected: true },
  { name: "Appointment list: each paper listed once", actual: () => { const keys = appointmentFor(lowWageParentInCA).documentKeys; return keys.length === new Set(keys).size; }, expected: true },
  { name: "Appointment list: with only maybes, the maybes become the list", actual: () => { const list = appointmentFor({ state: "TX", workIncome: 2000 }); return list.onlyMaybes && list.mainMatches.some(match => match.program.id === "snap"); }, expected: true },
  { name: "Appointment list: nothing matched gives an empty list", actual: () => appointmentFor({ workIncome: 1e6, savings: 1e6 }).mainMatches.length, expected: 0 },
  { name: "Appointment page has a print stylesheet", actual: () => /@media print\{[\s\S]*?\.appointment/.test(pageText), expected: true }
];

/* ---------- 4c6. Shared computers: answers clear when the tab closes ---------- */
const SHARED_COMPUTER_CASES = [
  { name: "Answers are saved in sessionStorage", actual: () => pageText.includes("sessionStorage.setItem(STORAGE_KEY"), expected: true },
  { name: "Answers and ticked papers are never saved in localStorage", actual: () => /localStorage\.setItem\((STORAGE_KEY|DOCS_KEY)/.test(pageText), expected: false },
  { name: "Old answers left in localStorage are removed", actual: () => pageText.includes("localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(DOCS_KEY);"), expected: true },
  { name: "Results screen tells people on shared computers how to clear answers", actual: () => resultsScreenHtml.includes("On a shared or public computer?"), expected: true }
];

/* ---------- 4d. Local help ordering ---------- */
const LOCAL_HELP_CASES = [
  { name: "Homeless: shelter listed first", actual: () => rules.getLocalHelp(makeAnswers({ isHomeless: true }))[0].id, expected: "shelter" },
  { name: "No food: food listed first", actual: () => rules.getLocalHelp(makeAnswers({ noFoodNow: true }))[0].id, expected: "food" },
  { name: "Every kind of help still listed once", actual: () => rules.getLocalHelp(makeAnswers({ isHomeless: true, noFoodNow: true, facingEviction: true })).length, expected: 7 }
];

/* ---------- 5. Run everything and report ---------- */
let failureCount = 0;
function fail(message) { failureCount++; console.log("FAIL  " + message); }

for (const testCase of TEST_CASES) {
  const answers = makeAnswers(testCase.answers);
  const statusById = Object.fromEntries(rules.PROGRAMS.map(program => [program.id, program.check(answers).status]));
  const matchedIds = Object.keys(statusById).filter(id => statusById[id] !== "no");
  let passed = true;

  for (const [programId, expectedStatus] of Object.entries(testCase.expect || {})) {
    if (statusById[programId] !== expectedStatus) { passed = false; fail(`${testCase.name}: ${programId} was ${statusById[programId]}, expected ${expectedStatus}`); }
  }
  if (testCase.onlyMatches) {
    const unexpected = matchedIds.filter(id => !testCase.onlyMatches.includes(id));
    if (unexpected.length) { passed = false; fail(`${testCase.name}: unexpected matches ${unexpected.join(", ")}`); }
  }
  if (passed) console.log("ok    " + testCase.name);
}

/* ---------- 4e. Housing notice helper: California deadline counting ----------
   Each expected date was counted by hand from the rule named, using the
   California court holiday calendars for 2026 and 2027.                       */
const deadlineFor = (noticeId, receivedDate) => {
  const guidance = rules.getHousingGuidance(noticeId, "CA", receivedDate, "2026-01-01");
  return guidance.deadline ? guidance.deadline.date : "no deadline";
};
const HOUSING_CASES = [
  // Paused until a tenant lawyer or legal aid office reviews it; change this test only after that review.
  // The checks below still run so the rules stay correct while it's off.
  { name: "Housing notice helper is paused until its legal review", actual: () => rules.HOUSING_HELPER_IS_ON, expected: false },
  { name: "Paused helper's fields start hidden in the page", actual: () => (pageText.match(/<div data-housing-helper hidden>/g) || []).length, expected: 2 },
  { name: "Paused screen in California starts with LawHelpCA", actual: () => rules.getHousingHelp("CA")[0].link, expected: "https://www.lawhelpca.org" },
  { name: "Paused screen in other states starts with lawhelp.org", actual: () => rules.getHousingHelp("TX")[0].link, expected: "https://www.lawhelp.org" },
  { name: "The page says it isn't a government site", actual: () => pageText.includes("<p data-i18n>Benefits Finder is a personal project. It is not a government site"), expected: true },
  // DRE's own example: a 3-day notice served the Friday before Labor Day runs Tue, Wed, Thu
  { name: "3-day pay or quit skips weekend and Labor Day (DRE example)", actual: () => deadlineFor("payOrQuit", "2026-09-04"), expected: "2026-09-10" },
  { name: "3-day pay or quit served Wednesday ends Monday", actual: () => deadlineFor("payOrQuit", "2026-12-02"), expected: "2026-12-07" },
  { name: "3-day pay or quit skips Thanksgiving and the day after", actual: () => deadlineFor("payOrQuit", "2026-11-24"), expected: "2026-12-01" },
  { name: "3-day perform or quit counts court days too", actual: () => deadlineFor("performOrQuit", "2026-12-23"), expected: "2026-12-29" },
  // 3-day notice to quit (no cure): calendar days, a Sunday end moves to Monday
  { name: "3-day quit counts calendar days, Sunday end moves to Monday", actual: () => deadlineFor("quitNoCure", "2026-12-03"), expected: "2026-12-07" },
  { name: "3-day quit ending on a weekday stays put", actual: () => deadlineFor("quitNoCure", "2026-12-07"), expected: "2026-12-10" },
  // 30-day notice ending on a Saturday moves to Monday
  { name: "30-day notice ending Saturday moves to Monday", actual: () => deadlineFor("thirtyDay", "2026-11-26"), expected: "2026-12-28" },
  // 60-day notice ending on Christmas Day 2026 (Friday) moves to Monday Dec 28
  { name: "60-day notice ending on Christmas moves to the next court day", actual: () => deadlineFor("sixtyDay", "2026-10-26"), expected: "2026-12-28" },
  // Court papers: 10 court days (CCP 1167, since January 2025)
  { name: "Court papers: 10 court days", actual: () => deadlineFor("courtPapers", "2026-12-04"), expected: "2026-12-18" },
  { name: "Court papers: skips Christmas and New Year's Day", actual: () => deadlineFor("courtPapers", "2026-12-18"), expected: "2027-01-05" },
  // Farmworkers Day 2027 is uncertain, so it counts as a court day (earlier, safer date)
  { name: "Court papers: uncertain 2027 Farmworkers Day counts as a court day", actual: () => deadlineFor("courtPapers", "2027-03-29"), expected: "2027-04-12" },
  // Never guess past the holiday list
  { name: "No date when the count runs past our holiday list", actual: () => deadlineFor("courtPapers", "2027-12-27"), expected: null },
  { name: "No date before our holiday list starts", actual: () => deadlineFor("payOrQuit", "2025-12-30"), expected: null },
  // Notices with no count, and states other than California, never get a date
  { name: "Sheriff's notice has no counted date (it's printed on the notice)", actual: () => deadlineFor("sheriffNotice", "2026-12-04"), expected: "no deadline" },
  { name: "No date counted outside California", actual: () => rules.getHousingGuidance("payOrQuit", "TX", "2026-12-04", "2026-12-04").deadline, expected: null },
  { name: "Asks for the date when it's missing", actual: () => rules.getHousingGuidance("payOrQuit", "CA", "", "2026-12-04").needsDate, expected: true },
  { name: "A passed date says so", actual: () => rules.getHousingGuidance("payOrQuit", "CA", "2026-11-02", "2026-12-04").deadline.notes[0].startsWith("This date has already passed"), expected: true },
  { name: "Every counted date asks to confirm with legal aid", actual: () => rules.getHousingGuidance("thirtyDay", "CA", "2026-12-04", "2026-12-04").deadline.notes.some(note => note.includes("confirm this date with legal aid")), expected: true },
  { name: "Checklist includes the key date", actual: () => rules.getHousingGuidance("payOrQuit", "CA", "2026-12-02", "2026-12-01").checklist.some(line => line.startsWith("By Monday, December 7, 2026")), expected: true },
  // Help links: California gets LawHelpCA and the court guide, other states get lawhelp.org
  { name: "California housing help starts with LawHelpCA", actual: () => rules.getHousingGuidance("payOrQuit", "CA", "", "").help[0].link, expected: "https://www.lawhelpca.org" },
  { name: "Other states get no California-only help", actual: () => rules.getHousingGuidance("payOrQuit", "TX", "", "").help.some(help => help.californiaOnly), expected: false },
  // Reading a photo: words on the page pick the notice type; dates are found as written
  { name: "Photo text: 3-day pay or quit", actual: () => rules.matchNoticeFromText("THREE-DAY NOTICE TO\nPAY RENT OR QUIT"), expected: "payOrQuit" },
  { name: "Photo text: summons", actual: () => rules.matchNoticeFromText("SUMMONS (CITACION JUDICIAL) UNLAWFUL DETAINER-EVICTION"), expected: "courtPapers" },
  { name: "Photo text: sheriff's notice beats unlawful detainer", actual: () => rules.matchNoticeFromText("Unlawful detainer case. NOTICE TO VACATE"), expected: "sheriffNotice" },
  { name: "Photo text: 60-day notice", actual: () => rules.matchNoticeFromText("Sixty-Day Notice of Termination of Tenancy"), expected: "sixtyDay" },
  { name: "Photo text: 3-day notice to quit", actual: () => rules.matchNoticeFromText("3-Day Notice to Quit for nuisance"), expected: "quitNoCure" },
  // Landlord notices that warn about a court case must not be read as court papers (10 days instead of 3)
  { name: "Photo text: pay or quit that warns of unlawful detainer", actual: () => rules.matchNoticeFromText("THREE-DAY NOTICE TO PAY RENT OR QUIT. If you fail to pay, the landlord will file an unlawful detainer"), expected: "payOrQuit" },
  { name: "Photo text: 60-day notice that warns of unlawful detainer", actual: () => rules.matchNoticeFromText("60-Day Notice of Termination. Staying longer may lead to unlawful detainer"), expected: "sixtyDay" },
  { name: "Photo text: 30-day notice to vacate isn't the sheriff's notice", actual: () => rules.matchNoticeFromText("30-Day Notice to Vacate"), expected: "thirtyDay" },
  { name: "Photo text: 60-day notice that says 'this notice to vacate'", actual: () => rules.matchNoticeFromText("60-Day Notice of Termination. This notice to vacate is given under Civil Code 1946.1"), expected: "sixtyDay" },
  { name: "Photo text: complaint that lists a 3-day notice is still court papers", actual: () => rules.matchNoticeFromText("UD-100 COMPLAINT UNLAWFUL DETAINER 3-day notice to pay rent or quit"), expected: "courtPapers" },
  { name: "Photo text: nothing matched", actual: () => rules.matchNoticeFromText("Happy holidays from the management"), expected: "" },
  { name: "Photo text: dates found as written", actual: () => rules.findDatesInText("Served Dec. 4, 2026. Due 12/09/2026 or 9 de diciembre de 2026").join(" | "), expected: "Dec. 4, 2026 | 12/09/2026 | 9 de diciembre de 2026" }
];

for (const numberCase of [...NUMBER_CASES, ...LINK_CASES, ...LETTER_CASES, ...URGENT_CASES, ...APPEAL_KEEP_CASES, ...WORK_RULE_CASES, ...PRIVACY_CASES, ...PERSON_STEP_CASES, ...SHARED_COMPUTER_CASES, ...LOCAL_HELP_CASES, ...HOUSING_CASES]) {
  const actual = numberCase.actual();
  if (actual === numberCase.expected) console.log("ok    " + numberCase.name);
  else fail(`${numberCase.name}: got ${actual}, expected ${numberCase.expected}`);
}

/* ---------- 6. Spanish: every piece of English text has a translation ---------- */
// Gather every English text the page can show: t("...") calls, data-i18n
// elements, and the text inside the data tables. Then switch to Spanish and run it all.
const neededEnglish = new Set();

// t("...") written directly in the code
for (const match of pageText.matchAll(/\bt\("((?:[^"\\]|\\.)*)"/g)) neededEnglish.add(JSON.parse(`"${match[1]}"`));

// data-i18n elements in the page itself (before the script)
const pageHtml = pageText.slice(0, pageText.indexOf("<script>"));
for (const match of pageHtml.matchAll(/<(\w+)[^>]*?\sdata-i18n(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) neededEnglish.add(match[2].replace(/\s+/g, " ").trim());

// Text inside the data tables, translated when it is shown
for (const program of rules.PROGRAMS) {
  [program.name, program.timing, program.gives, ...program.steps].forEach(text => neededEnglish.add(text));
  if (program.californiaHelp) neededEnglish.add(program.californiaHelp.text);
  neededEnglish.add(rules.getPersonStep(program).text);
  if (program.immigrationNote) neededEnglish.add(program.immigrationNote);
}
Object.values(rules.DOCUMENTS).forEach(text => neededEnglish.add(text));
rules.SITUATIONS.forEach(([, label]) => neededEnglish.add(label));
rules.NOTICE_TYPES.forEach(notice => neededEnglish.add(notice.label));
rules.LOCAL_HELP.forEach(help => [help.title, help.text, help.linkText].forEach(text => neededEnglish.add(text)));
rules.HOUSING_HELP.forEach(help => [help.title, help.text, help.linkText].forEach(text => neededEnglish.add(text)));
rules.HOUSING_NOTICES.forEach(notice => [notice.label, notice.meaning, ...notice.steps].forEach(text => neededEnglish.add(text)));
[...rules.HOUSING_CHECKLIST_START, ...rules.HOUSING_CHECKLIST_END].forEach(text => neededEnglish.add(text));

for (const english of neededEnglish) if (rules.SPANISH[english] === undefined) rules.missingTranslations.add(english);

// Run every letter, program and urgent action in Spanish, so text built from pieces is checked too
rules.setLanguage("es");
for (const notice of rules.NOTICE_TYPES) {
  for (const programId of ["snap", "medicaid", "tanf", "ssi", "unemployment", "other"]) {
    for (const stateCode of ["CA", "TX"]) {
      const guidance = rules.getLetterGuidance(notice.id, programId, stateCode);
      if (guidance.appeal) rules.buildAppealRequest(guidance.appeal, "1 de mayo", "mi ingreso bajó");
    }
  }
}
for (const testCase of TEST_CASES) {
  const answers = makeAnswers(testCase.answers);
  rules.PROGRAMS.forEach(program => program.check(answers));
  rules.getUrgentActions(answers);
}
rules.getUrgentActions(makeAnswers(EVERY_BOX));
for (const notice of rules.HOUSING_NOTICES) {
  rules.getHousingGuidance(notice.id, "CA", "2026-11-02", "2026-12-04");   // a passed date, so every note is built
  rules.getHousingGuidance(notice.id, "CA", "2027-12-27", "2026-12-04");   // past the holiday list
  rules.getHousingGuidance(notice.id, "TX", "2026-12-04", "2026-12-04");
}
rules.getHousingGuidance("courtPapers", "CA", "2026-12-04", "2026-12-04");
rules.setLanguage("en");

if (rules.missingTranslations.size === 0) console.log("ok    Every English text has a Spanish translation");
else fail("Missing Spanish for:\n" + [...rules.missingTranslations].map(text => "        " + JSON.stringify(text) + ": \"\",").join("\n"));

// Each translation keeps the same {placeholders} as its English
const placeholdersIn = text => (text.match(/\{\w+\}/g) || []).sort().join(" ");
const placeholderMismatches = Object.entries(rules.SPANISH).filter(([english, spanish]) => placeholdersIn(english) !== placeholdersIn(spanish));
if (placeholderMismatches.length === 0) console.log("ok    Spanish placeholders match the English");
else fail("Placeholders differ for: " + placeholderMismatches.map(([english]) => english).join(" | "));

console.log(failureCount === 0 ? "\nAll tests passed." : `\n${failureCount} test(s) failed.`);
process.exit(failureCount === 0 ? 0 : 1);
