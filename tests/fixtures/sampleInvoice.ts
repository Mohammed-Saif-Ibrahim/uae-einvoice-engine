import type { CanonicalInvoice } from "../../src/core/models/canonicalInvoice.js";

/** A minimal, valid PINT-AE self-billing invoice: one standard-rated line. */
export function buildSampleInvoice(): CanonicalInvoice {
  return {
    profile: {
      jurisdiction: "AE",
      type: "SELF_BILLING",
      version: "1.0.4",
      specificationIdentifier: "urn:peppol:pint:selfbilling-1@ae-1",
      businessProcess: "urn:peppol:bis:selfbilling",
    },
    document: {
      type: "INVOICE",
      id: "INV-10025",
      uuid: "3f6b6b1e-6b1a-4e2a-9b8b-0b0f6a2c9a11",
      issueDate: "2026-08-13",
      dueDate: "2026-08-20",
      currency: "AED",
    },
    transaction: {},
    seller: {
      endpoint: { scheme: "0235", value: "1009900000123" },
      legal: { name: "Acme Trading LLC", registrationType: "TL", registrationNumber: "112345678900003", authorityName: "Dubai Economy" },
      address: { line1: "Sheikh Zayed Road", city: "Dubai", subdivision: "DXB", countryCode: "AE" },
      vatNumber: "100000000000003",
    },
    buyer: {
      endpoint: { scheme: "0235", value: "100000777777703" },
      legal: { name: "Beta Buyer FZE", registrationType: "TL", authorityName: "Abu Dhabi DED" },
      address: { line1: "Corniche Road", city: "Abu Dhabi", subdivision: "AUH", countryCode: "AE" },
      vatNumber: "100000777777703",
    },
    payment: { meansCode: "30", accountIdentifier: "AE070331234567890123456" },
    lines: [
      {
        id: "1",
        quantity: 2,
        unitCode: "EA",
        item: { name: "Consulting services", type: "S", serviceAccountingCode: "SAC-001" },
        price: { net: 500, baseQuantity: 1, unitCode: "EA" },
        tax: { category: "S", rate: 5 },
      },
    ],
    totals: {},
  };
}
