// Run from the repo root: npx tsx verification/billing-pack-schematron-run/generate-sample-xml.ts
import { processInvoice } from "../../src/pipeline/processInvoice.js";
import type { CanonicalInvoice } from "../../src/core/models/canonicalInvoice.js";
import { writeFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const HERE = dirname(fileURLToPath(import.meta.url));

const base: CanonicalInvoice = {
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
    legal: { name: "Beta Buyer FZE", registrationType: "TL", authorityName: "Abu Dhabi DED", registrationNumber: "112345678900099" },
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

// 1. Self-billing invoice (389)
const invResult = processInvoice(structuredClone(base));
console.log("Invoice 389 valid:", invResult.valid);
if (!invResult.valid) console.log(JSON.stringify(invResult.validation.issues, null, 2));
else writeFileSync(join(HERE, "selfbilling-invoice-389.xml"), invResult.xml!);

// 2. Self-billing credit note (261)
const cnDoc = structuredClone(base);
cnDoc.document.type = "CREDIT_NOTE";
cnDoc.document.id = "CN-10025";
(cnDoc as any).creditNote = { reasonCode: "DL8.61.1.D" };
(cnDoc as any).references = { precedingInvoice: { id: "INV-10025", issueDate: "2026-08-13" } };
const cnResult = processInvoice(cnDoc);
console.log("Credit note 261 valid:", cnResult.valid);
if (!cnResult.valid) console.log(JSON.stringify(cnResult.validation.issues, null, 2));
else writeFileSync(join(HERE, "selfbilling-creditnote-261.xml"), cnResult.xml!);

// 3. Out of scope invoice (480)
const oosDoc = structuredClone(base);
oosDoc.lines[0].tax = { category: "O" } as any;
oosDoc.seller.vatNumber = undefined as any;
oosDoc.seller.taxIdentificationNumber = "1123456789";
oosDoc.buyer.legal.registrationNumber = "112345678900099";
const oosResult = processInvoice(oosDoc, { outOfScope: true });
console.log("Out-of-scope invoice 480 valid:", oosResult.valid);
if (!oosResult.valid) console.log(JSON.stringify(oosResult.validation.issues, null, 2));
else writeFileSync(join(HERE, "outofscope-invoice-480.xml"), oosResult.xml!);
