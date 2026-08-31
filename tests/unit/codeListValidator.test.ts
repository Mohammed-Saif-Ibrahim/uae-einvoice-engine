import { describe, expect, it } from "vitest";
import { validateCodeLists } from "../../src/core/validation/codeListValidator.js";
import { buildSampleInvoice } from "../fixtures/sampleInvoice.js";

describe("validateCodeLists", () => {
  it("passes for a valid sample invoice", () => {
    expect(validateCodeLists(buildSampleInvoice()).valid).toBe(true);
  });

  it("requires a subdivision for AE addresses", () => {
    const doc = buildSampleInvoice();
    doc.seller.address.subdivision = undefined;
    const result = validateCodeLists(doc);
    expect(result.issues.some((i) => i.ruleId === "ae-address-subdivision-required")).toBe(true);
  });

  it("rejects an invalid subdivision code", () => {
    const doc = buildSampleInvoice();
    doc.seller.address.subdivision = "XYZ";
    const result = validateCodeLists(doc);
    expect(result.issues.some((i) => i.ruleId === "ae-address-subdivision-invalid")).toBe(true);
  });

  it("rejects an invalid tax category code", () => {
    const doc = buildSampleInvoice();
    // @ts-expect-error deliberately invalid for the test
    doc.lines[0]!.tax.category = "X";
    const result = validateCodeLists(doc);
    expect(result.issues.some((i) => i.ruleId === "tax-category-invalid")).toBe(true);
  });
});
