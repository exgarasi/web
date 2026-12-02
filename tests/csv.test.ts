import assert from "node:assert/strict";
import test from "node:test";
import { toCsv } from "../src/lib/csv";

test("quotes CSV cells and doubles embedded quotes", () => {
  assert.equal(toCsv([["a,b", 'say "hi"', "line\nbreak"]]), '"a,b","say ""hi""","line\nbreak"');
});

test("neutralizes spreadsheet formulas, including leading whitespace", () => {
  assert.equal(toCsv([["=1+1", "  @SUM(A1:A2)", "-2", 12]]), '"\'=1+1","\'  @SUM(A1:A2)","\'-2","12"');
});

