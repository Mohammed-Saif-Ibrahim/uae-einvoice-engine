import { describe, expect, it } from "vitest";
import {
  calculateLineNetAmount,
  calculateLines,
  calculateTotals,
  calculateVatAmount,
  calculateVatBreakdown,
} from "../../src/core/calculation/calculator.js";
import type { Line } from "../../src/core/models/canonicalInvoice.js";

const baseLine: Line = {
  id: "1",
  quantity: 2,
  unitCode: "EA",
  item: { name: "Widget" },
  price: { net: 100, baseQuantity: 1 },
  tax: { category: "S", rate: 5 },
};

describe("calculateLineNetAmount", () => {
  it("multiplies quantity by unit price when baseQuantity = 1", () => {
    expect(calculateLineNetAmount(baseLine)).toBe(200);
  });

  it("divides by baseQuantity when priced per multiple units", () => {
    const line: Line = { ...baseLine, quantity: 10, price: { net: 50, baseQuantity: 5 } };
    // 10 * (50/5) = 100
    expect(calculateLineNetAmount(line)).toBe(100);
  });

  it("adds charges and subtracts allowances", () => {
    const line: Line = {
      ...baseLine,
      charges: [{ reason: "Handling", amount: 10 }],
      allowances: [{ reason: "Discount", amount: 5 }],
    };
    // 200 + 10 - 5
    expect(calculateLineNetAmount(line)).toBe(205);
  });
});

describe("calculateVatAmount", () => {
  it("computes standard rate VAT", () => {
    expect(calculateVatAmount("S", 5, 200)).toBe(10);
  });
  it("returns 0 for exempt", () => {
    expect(calculateVatAmount("E", undefined, 200)).toBe(0);
  });
  it("returns 0 for zero-rated", () => {
    expect(calculateVatAmount("Z", 0, 200)).toBe(0);
  });
  it("returns 0 for outside scope", () => {
    expect(calculateVatAmount("O", undefined, 200)).toBe(0);
  });
  it("returns 0 for reverse charge (buyer self-accounts)", () => {
    expect(calculateVatAmount("AE", 5, 200)).toBe(0);
  });
  it("returns 0 for standard-rate additional VAT (Ν)", () => {
    expect(calculateVatAmount("Ν", undefined, 200)).toBe(0);
  });
});

describe("calculateVatBreakdown", () => {
  it("groups lines by category and rate", () => {
    const lines = calculateLines([
      baseLine,
      { ...baseLine, id: "2", tax: { category: "S", rate: 5 } },
      { ...baseLine, id: "3", tax: { category: "Z", rate: 0 } },
    ]);
    const breakdown = calculateVatBreakdown(lines, undefined, undefined);
    expect(breakdown).toHaveLength(2);
    const standard = breakdown.find((b) => b.category === "S");
    expect(standard?.taxableAmount).toBe(400);
    expect(standard?.taxAmount).toBe(20);
    const zero = breakdown.find((b) => b.category === "Z");
    expect(zero?.taxableAmount).toBe(200);
    expect(zero?.taxAmount).toBe(0);
  });
});

describe("calculateTotals", () => {
  it("follows the BIS formula chain", () => {
    const lines = calculateLines([baseLine]);
    const breakdown = calculateVatBreakdown(lines, undefined, undefined);
    const totals = calculateTotals(lines, undefined, undefined, breakdown, undefined, undefined);
    expect(totals.lineExtensionAmount).toBe(200);
    expect(totals.taxExclusiveAmount).toBe(200);
    expect(totals.taxAmount).toBe(10);
    expect(totals.taxInclusiveAmount).toBe(210);
    expect(totals.payableAmount).toBe(210);
  });

  it("accounts for allowances, charges, paid amount and rounding", () => {
    const lines = calculateLines([baseLine]);
    const allowances = [{ amount: 20, taxCategory: "S" as const, reason: "Volume" }];
    const charges = [{ amount: 5, taxCategory: "S" as const, reason: "Delivery" }];
    const breakdown = calculateVatBreakdown(lines, allowances, charges);
    const totals = calculateTotals(lines, allowances, charges, breakdown, { paidAmount: 50, roundingAmount: 0.01 }, undefined);
    // taxExclusive = 200 - 20 + 5 = 185
    expect(totals.taxExclusiveAmount).toBe(185);
    expect(totals.payableAmount).toBeCloseTo(totals.taxInclusiveAmount! - 50 + 0.01, 5);
  });
});
