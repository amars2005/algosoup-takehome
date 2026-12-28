import assert from "node:assert/strict";
import test from "node:test";
import { formatPence, parsePounds, penceToInput } from "./money.ts";

test("parsePounds reads amounts people type", () => {
  const cases: [string, number][] = [
    ["45", 4500], ["45.5", 4550], ["45.50", 4550], ["£1,200", 120000],
    [" 0.07 ", 7], ["1234567.89", 123456789], ["19.99", 1999], ["0", 0],
  ];
  for (const [input, pence] of cases) assert.equal(parsePounds(input), pence, input);
});

test("parsePounds rejects anything unclear", () => {
  for (const input of ["", "-5", "1,20", "1.234", "ten", "1e3", "45.", ".50", "12,34,567", "99999999999"]) {
    assert.equal(parsePounds(input), null, input);
  }
});

test("formatPence and penceToInput", () => {
  assert.equal(formatPence(120000), "£1,200.00");
  assert.equal(formatPence(123456789), "£1,234,567.89");
  assert.equal(formatPence(7), "£0.07");
  assert.equal(formatPence(0), "£0.00");
  assert.equal(penceToInput(120050), "1200.50");
});
