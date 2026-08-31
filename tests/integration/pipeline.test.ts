import { describe, expect, it } from "vitest";
import { processInvoice } from "../../src/pipeline/processInvoice.js";
import { buildSampleInvoice } from "../fixtures/sampleInvoice.js";

describe("processInvoice", () => {
  it("validates, calculates and generates XML for a valid invoice", () => {
    const result = processInvoice(buildSampleInvoice());

    expect(result.valid).toBe(true);
    expect(result.validation.issues).toHaveLength(0);

    // Calculated fields
    expect(result.document.lines[0]!.netAmount).toBe(1000); // 2 * 500
    expect(result.document.lines[0]!.tax.amount).toBe(50); // 5%
    expect(result.document.totals.taxExclusiveAmount).toBe(1000);
    expect(result.document.totals.taxAmount).toBe(50);
    expect(result.document.totals.payableAmount).toBe(1050);
    expect(result.document.transaction.code).toBe("00000000");
    expect(result.document.document.typeCode).toBe("389"); // self-billing invoice

    // XML
    expect(result.xml).toBeDefined();
    expect(result.xml).toContain("<Invoice");
    expect(result.xml).toContain("<cbc:ID>INV-10025</cbc:ID>");
    expect(result.xml).toContain("urn:peppol:pint:selfbilling-1@ae-1");
  });

  it("resolves the credit note document type code and generates a CreditNote root", () => {
    const doc = buildSampleInvoice();
    doc.document.type = "CREDIT_NOTE";
    doc.document.id = "CN-1";
    doc.creditNote = { reasonCode: "VD" };

    const result = processInvoice(doc);
    expect(result.valid).toBe(true);
    expect(result.document.document.typeCode).toBe("261");
    expect(result.xml).toContain("<CreditNote");
  });

  it("does not generate XML when validation fails, and reports issues", () => {
    const doc = buildSampleInvoice();
    doc.seller.vatNumber = "not-a-trn";

    const result = processInvoice(doc);
    expect(result.valid).toBe(false);
    expect(result.xml).toBeUndefined();
    expect(result.validation.issues.length).toBeGreaterThan(0);
  });

  it("derives the transaction code from transaction flags", () => {
    const doc = buildSampleInvoice();
    doc.transaction.exports = true;
    doc.references = { incoterms: "FOB" };

    const result = processInvoice(doc);
    expect(result.document.transaction.code).toBe("00000001");
  });

  it("requires billingPeriod when summaryInvoice = true", () => {
    const doc = buildSampleInvoice();
    doc.transaction.summaryInvoice = true;

    const result = processInvoice(doc);
    expect(result.valid).toBe(false);
    expect(result.validation.issues.some((i) => i.ruleId === "summary-invoice-requires-period")).toBe(true);
  });
});
