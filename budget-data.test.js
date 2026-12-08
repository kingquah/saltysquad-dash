import test from "node:test";
import assert from "node:assert/strict";
import {
  BUDGET_MONTHS,
  BUDGET_STRUCTURE,
  budgetYearTabs,
  latestPriorBudgetYear,
  copyBudgetLinesWithBlankActuals,
  templateBudgetLines,
  emptyActuals,
  buildMergedStructure,
  computeBudgetRows,
  budgetDisplayLabel,
} from "./budget-data.js";

test("year tabs keep stored years and add the next calendar year", () => {
  const today = new Date(2026, 11, 3);
  assert.deepEqual(budgetYearTabs([2026, 2025, 2026], today), [2025, 2026, 2027]);
  assert.deepEqual(budgetYearTabs(["2025", 2026, 2027], new Date(2027, 0, 1)), [2025, 2026, 2027, 2028]);
  assert.deepEqual(budgetYearTabs([], today), [2026, 2027]);
});

test("latest prior year skips the target year and anything after it", () => {
  assert.equal(latestPriorBudgetYear([2025, 2026, 2027], 2027), 2026);
  assert.equal(latestPriorBudgetYear([2025, 2026], 2028), 2026);
  assert.equal(latestPriorBudgetYear([2027], 2027), null);
  assert.equal(latestPriorBudgetYear([], 2026), null);
});

test("copy keeps budgets and custom metadata, and blanks every actual", () => {
  const source = [
    {
      id: "keep-me-out",
      year: 2026,
      line_key: "total_sales",
      monthly_budget: "450000",
      actuals: { Jan: 150000, Feb: 300000, Dec: 510000 },
      hidden: false,
      is_custom: false,
      label: null,
      section: null,
    },
    {
      id: "custom-id",
      year: 2026,
      line_key: "custom_1783655968860_931",
      monthly_budget: "1200.50",
      actuals: { Jan: 99, Feb: 5 },
      hidden: true,
      is_custom: true,
      label: "Stripe Fees for Malaysia",
      section: "Professional Services",
    },
  ];

  const copied = copyBudgetLinesWithBlankActuals(source, 2027);
  assert.equal(copied.length, 2);
  assert.deepEqual(Object.keys(copied[0]).sort(), ["actuals", "hidden", "is_custom", "label", "line_key", "monthly_budget", "section", "year"].sort());
  assert.equal(copied[0].year, 2027);
  assert.equal(copied[0].line_key, "total_sales");
  assert.equal(copied[0].monthly_budget, 450000);
  assert.equal(copied[1].monthly_budget, 1200.5);
  assert.equal(copied[1].hidden, true);
  assert.equal(copied[1].is_custom, true);
  assert.equal(copied[1].label, "Stripe Fees for Malaysia");
  assert.equal(copied[1].section, "Professional Services");
  assert.equal(copied[1].line_key, "custom_1783655968860_931");

  for (const row of copied) {
    assert.deepEqual(Object.keys(row.actuals), BUDGET_MONTHS);
    for (const month of BUDGET_MONTHS) assert.equal(row.actuals[month], 0);
  }
  assert.notEqual(copied[0].actuals, copied[1].actuals);
  copied[0].actuals.Jan = 1;
  assert.equal(copied[1].actuals.Jan, 0);
  assert.equal(source[0].actuals.Jan, 150000);
  assert.deepEqual(source[0].actuals, { Jan: 150000, Feb: 300000, Dec: 510000 });
});

test("copy can omit columns the database does not have yet", () => {
  const [row] = copyBudgetLinesWithBlankActuals(
    [{ line_key: "rental", monthly_budget: 4200, actuals: { Jan: 4200 }, hidden: true, is_custom: true, label: "Rent", section: "Fixed" }],
    2027,
    { includeHidden: false, includeCustom: false },
  );
  assert.deepEqual(row, { year: 2027, line_key: "rental", monthly_budget: 4200, actuals: emptyActuals() });
});

test("template fallback uses monthly budgets and zero actuals, not sheet placeholders", () => {
  const lines = templateBudgetLines(2024);
  const sales = BUDGET_STRUCTURE.find(row => row.key === "total_sales");
  const marketing = BUDGET_STRUCTURE.find(row => row.key === "digital_mkt");
  const salesLine = lines.find(row => row.line_key === "total_sales");
  const marketingLine = lines.find(row => row.line_key === "digital_mkt");

  assert.ok(sales.actuals[0] > 0);
  assert.ok(marketing.actuals[0] > 0);
  assert.equal(lines.length, BUDGET_STRUCTURE.filter(row => row.kind === "input").length);
  assert.equal(salesLine.monthly_budget, sales.budget);
  assert.equal(marketingLine.monthly_budget, marketing.budget);
  for (const month of BUDGET_MONTHS) {
    assert.equal(salesLine.actuals[month], 0);
    assert.equal(marketingLine.actuals[month], 0);
  }
  assert.equal(salesLine.hidden, false);
  assert.equal(salesLine.is_custom, false);
  assert.equal(salesLine.label, null);
  assert.equal(salesLine.section, null);
});

test("variable expenses sit between professional services and subscriptions", () => {
  const rows = buildMergedStructure([
    {
      line_key: "custom_1783655968860_931",
      label: "Stripe Fees for Malaysia",
      section: "Professional Services",
      hidden: false,
    },
    {
      line_key: "custom_1782319348718_567",
      label: "influencer marketing",
      section: "Professional Services",
      hidden: true,
    },
  ]);
  const labels = rows.map(r => r.label);
  const start = labels.indexOf("Variable expenses");
  assert.deepEqual(labels.slice(start, start + 10), [
    "Variable expenses",
    "Stripe fee (MY)",
    "Stripe fee (SG)",
    "Ad spend",
    "Marketing material",
    "Entertainment",
    "Company trip",
    "Overseas business travel",
    "Miscellaneous",
    "Subscriptions",
  ]);
  assert.ok(labels.indexOf("Professional Services") < start);
  assert.equal(labels.filter(l => l === "Entertainment").length, 1);
  assert.equal(labels.includes("Stripe Fee for Singapore"), false);
  assert.equal(labels.includes("Ads Spend"), false);
  assert.equal(labels.includes("Company Trip, Overseas Trip, Culture"), false);
  assert.equal(budgetDisplayLabel("custom_1783655968860_931", "Stripe Fees for Malaysia"), "Stripe fee (MY)");
  // The other professional-services custom line still ends that section, not Variable expenses.
  const cleaning = labels.indexOf("Cleaning Service (Jasin)");
  assert.ok(labels.indexOf("influencer marketing") > cleaning);
  assert.ok(labels.indexOf("influencer marketing") < start);

  const expenses = BUDGET_STRUCTURE.find(r => r.key === "total_expenses");
  for (const key of ["stripe", "ads_spend", "mkt_materials", "entertainment", "company_trip", "overseas_travel", "misc_prof"]) {
    assert.ok(expenses.members.includes(key), key);
  }

  const lines = {
    total_sales: { monthly_budget: 0, actuals: { Jul: 0 }, hidden: false },
    entertainment: { monthly_budget: 2000, actuals: { Jul: 773, Oct: 995.15 }, hidden: false },
    stripe: { monthly_budget: 500, actuals: { Jul: 2500, Oct: 1379.97 }, hidden: false },
    "custom_1783655968860_931": { monthly_budget: 0, actuals: { Jul: 0, Oct: 0 }, hidden: false, is_custom: true, label: "Stripe Fees for Malaysia", section: "Professional Services" },
  };
  const withNew = computeBudgetRows(lines, { Jul: 1000, Oct: 1000 }, false, { Jul: 0, Oct: 0 });
  const net = withNew.find(r => r.key === "net_profit");
  assert.equal(net.actuals.Jul, 1000 - 773 - 2500);
  assert.equal(net.actuals.Oct, 1000 - 995.15 - 1379.97);
  assert.equal(withNew.find(r => r.key === "overseas_travel").actuals.Jul, 0);
  assert.equal(withNew.find(r => r.key === "total_expenses").actuals.Jul, 773 + 2500);
});
