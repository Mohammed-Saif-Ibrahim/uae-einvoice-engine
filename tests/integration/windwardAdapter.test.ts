import { describe, expect, it } from "vitest";
import { WindwardAdapter, type WindwardRawInvoice, type WindwardTenantConfig } from "../../src/adapters/windward/index.js";
import { processInvoice } from "../../src/pipeline/processInvoice.js";

const tenant: WindwardTenantConfig = {
  seller: {
    legalName: "Acme Trading LLC",
    trn: "100000000000003",
    authorityName: "Dubai Economy",
    legalRegistrationNumber: "112345678900003",
    addressLine1: "Sheikh Zayed Road",
    city: "Dubai",
    subdivision: "DXB",
    countryCode: "AE",
    electronicAddress: "1000000001",
  },
};

const rawInvoice: WindwardRawInvoice = {
  invoiceNumber: "WW-2001",
  invoiceDate: "2026-08-14",
  dueDate: "2026-08-21",
  currencyCode: "AED",
  paymentMeansCode: "30",
  paymentAccountIdentifier: "AE070331234567890123456",
  customer: {
    name: "Beta Buyer FZE",
    trn: "100000777777703",
    addressLine1: "Corniche Road",
    city: "Abu Dhabi",
    emirate: "Abu Dhabi",
    countryCode: "AE",
  },
  lines: [
    {
      lineNumber: "1",
      description: "Office chairs",
      sku: "CHAIR-01",
      quantity: 4,
      unit: "EA",
      unitPrice: 250,
      vatCode: "STANDARD",
      vatRate: 5,
    },
  ],
};

describe("WindwardAdapter", () => {
  it("maps a Windward invoice into a canonical document that passes the pipeline", () => {
    // Adapter is constructed with a dummy client config; getInvoice() is not exercised here.
    const adapter = new WindwardAdapter({ baseUrl: "https://example.invalid", apiKey: "test" }, tenant);
    const canonical = adapter.toCanonical(rawInvoice);

    expect(canonical.document.id).toBe("WW-2001");
    expect(canonical.seller.vatNumber).toBe("100000000000003");
    expect(canonical.buyer.address.subdivision).toBe("AUH");
    expect(canonical.lines[0]!.item.name).toBe("Office chairs");

    const result = processInvoice(canonical);
    expect(result.valid).toBe(true);
    expect(result.document.totals.payableAmount).toBe(1050); // 4 * 250 * 1.05
  });

  it("maps unmapped emirate strings to an undefined subdivision (surfaced by validation)", () => {
    const adapter = new WindwardAdapter({ baseUrl: "https://example.invalid", apiKey: "test" }, tenant);
    const badRaw: WindwardRawInvoice = {
      ...rawInvoice,
      customer: { ...rawInvoice.customer, emirate: "Not A Real Emirate" },
    };
    const canonical = adapter.toCanonical(badRaw);
    expect(canonical.buyer.address.subdivision).toBeUndefined();

    const result = processInvoice(canonical);
    expect(result.valid).toBe(false);
    expect(result.validation.issues.some((i) => i.ruleId === "ae-address-subdivision-required")).toBe(true);
  });
});
