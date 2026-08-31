import { describe, expect, it } from "vitest";
import { deriveTransactionCode, validateBusinessRules } from "../../src/core/validation/businessRules.js";
import { buildSampleInvoice } from "../fixtures/sampleInvoice.js";

describe("deriveTransactionCode", () => {
  it("packs flags into an 8-bit string in position order", () => {
    expect(
      deriveTransactionCode({
        freeTradeZone: false,
        deemedSupply: false,
        profitMarginScheme: false,
        summaryInvoice: false,
        continuousSupply: false,
        disclosedAgentBilling: false,
        ecommerce: false,
        exports: true,
      }),
    ).toBe("00000001");
  });

  it("all flags set produces all-ones", () => {
    expect(
      deriveTransactionCode({
        freeTradeZone: true,
        deemedSupply: true,
        profitMarginScheme: true,
        summaryInvoice: true,
        continuousSupply: true,
        disclosedAgentBilling: true,
        ecommerce: true,
        exports: true,
      }),
    ).toBe("11111111");
  });
});

describe("validateBusinessRules", () => {
  it("passes for a valid sample invoice", () => {
    const doc = buildSampleInvoice();
    const result = validateBusinessRules(doc);
    expect(result.valid).toBe(true);
  });

  it("rejects a malformed seller TRN", () => {
    const doc = buildSampleInvoice();
    doc.seller.vatNumber = "12345";
    const result = validateBusinessRules(doc);
    expect(result.valid).toBe(false);
    expect(result.issues.some((i) => i.ruleId === "ibr-132-ae")).toBe(true);
  });

  it("requires exemptionReason when category = E", () => {
    const doc = buildSampleInvoice();
    doc.lines[0]!.tax = { category: "E" };
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "vat-e-exemption-reason-required")).toBe(true);
  });

  it("requires standard rate (5%) when category = S", () => {
    const doc = buildSampleInvoice();
    doc.lines[0]!.tax = { category: "S", rate: 9 };
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "vat-s-rate-must-be-standard")).toBe(true);
  });

  it("requires buyer VAT number and standard item id for reverse charge lines", () => {
    const doc = buildSampleInvoice();
    doc.lines[0]!.tax = { category: "AE", rate: 5 };
    doc.buyer.vatNumber = undefined;
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "vat-ae-buyer-vat-required")).toBe(true);
    expect(result.issues.some((i) => i.ruleId === "vat-ae-standard-item-id-required")).toBe(true);
  });

  it("requires passportIssuingCountry when registrationType = PAS", () => {
    const doc = buildSampleInvoice();
    doc.seller.legal.registrationType = "PAS";
    doc.seller.legal.passportIssuingCountry = undefined;
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "registration-pas-requires-country")).toBe(true);
  });

  it("requires a preceding invoice reference for credit notes unless reason = VD", () => {
    const doc = buildSampleInvoice();
    doc.document.type = "CREDIT_NOTE";
    doc.creditNote = { reasonCode: "DL8.61.1.A" };
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "credit-note-preceding-invoice-required")).toBe(true);
  });

  it("allows credit notes without a preceding invoice when reason = VD", () => {
    const doc = buildSampleInvoice();
    doc.document.type = "CREDIT_NOTE";
    doc.creditNote = { reasonCode: "VD" };
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "credit-note-preceding-invoice-required")).toBe(false);
  });

  it("flags allowance/charge amount mismatches", () => {
    const doc = buildSampleInvoice();
    doc.allowances = [{ amount: 999, baseAmount: 100, percentage: 10, taxCategory: "S", reason: "Volume" }];
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "allowance-charge-amount-mismatch")).toBe(true);
  });

  // ibr-136-ae, verified against the real UAE jurisdiction Schematron
  // (PINT-jurisdiction-aligned-rules.sch): buyer legal registration
  // identifier is required for the out-of-scope document type codes.
  it("requires buyer.legal.registrationNumber for out-of-scope invoices (480)", () => {
    const doc = buildSampleInvoice();
    doc.document.typeCode = "480";
    doc.buyer.legal!.registrationNumber = undefined;
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "ibr-136-ae")).toBe(true);
  });

  it("requires buyer.legal.registrationNumber for out-of-scope credit notes (81)", () => {
    const doc = buildSampleInvoice();
    doc.document.typeCode = "81";
    doc.buyer.legal!.registrationNumber = undefined;
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "ibr-136-ae")).toBe(true);
  });

  it("passes ibr-136-ae once buyer.legal.registrationNumber is supplied for an out-of-scope document", () => {
    const doc = buildSampleInvoice();
    doc.document.typeCode = "480";
    doc.buyer.legal!.registrationNumber = "112345678900099";
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "ibr-136-ae")).toBe(false);
  });

  it("does not require buyer.legal.registrationNumber for self-billing document type codes", () => {
    const doc = buildSampleInvoice();
    doc.document.typeCode = "389"; // self-billing invoice, not out-of-scope
    doc.buyer.legal!.registrationNumber = undefined;
    const result = validateBusinessRules(doc);
    expect(result.issues.some((i) => i.ruleId === "ibr-136-ae")).toBe(false);
  });
});
