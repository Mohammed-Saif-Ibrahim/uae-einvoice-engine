/**
 * Converts a Windward-native invoice into the canonical model.
 *
 * Per the adapter contract, this mapper knows nothing about PINT-AE, UBL,
 * or UAE Schematron rules — it only knows how to translate Windward's shape
 * into the canonical shape. All UAE-specific derivation (VAT amounts,
 * totals, transaction codes, XML) happens later in `core/` and `uae/`,
 * driven by the pipeline.
 */
import { randomUUID } from "node:crypto";
import type { CanonicalInvoice, Line, TaxCategoryCode } from "../../core/models/canonicalInvoice.js";
import type { WindwardRawInvoice, WindwardTenantConfig } from "./types.js";

const EMIRATE_TO_SUBDIVISION: Record<string, string> = {
  "abu dhabi": "AUH",
  dubai: "DXB",
  sharjah: "SHJ",
  "umm al quwain": "UAQ",
  fujairah: "FUJ",
  ajman: "AJM",
  "ras al khaimah": "RAK",
};

const VAT_CODE_TO_CATEGORY: Record<NonNullable<WindwardRawInvoice["lines"][number]["vatCode"]>, TaxCategoryCode> = {
  STANDARD: "S",
  ZERO: "Z",
  EXEMPT: "E",
  OUT_OF_SCOPE: "O",
  REVERSE_CHARGE: "AE",
};

function mapSubdivision(emirate: string | undefined): string | undefined {
  if (!emirate) return undefined;
  return EMIRATE_TO_SUBDIVISION[emirate.trim().toLowerCase()];
}

function mapLine(raw: WindwardRawInvoice["lines"][number]): Line {
  const category = raw.vatCode ? VAT_CODE_TO_CATEGORY[raw.vatCode] : "S";
  return {
    id: raw.lineNumber,
    quantity: raw.quantity,
    unitCode: raw.unit ?? "EA",
    item: {
      name: raw.description,
      sellerItemId: raw.sku,
      // Windward's raw export doesn't distinguish goods/services classification
      // (HS vs SAC codes) in this generic shape, so `type` is left unset here.
      // A real integration should populate `type` + the matching classification
      // field once that data is available from the source system, since the
      // engine's business rules require it when `type` is present.
    },
    price: {
      net: raw.unitPrice,
      baseQuantity: 1,
      unitCode: raw.unit ?? "EA",
    },
    ...(raw.discountAmount
      ? { allowances: [{ reason: "Line discount", amount: raw.discountAmount }] }
      : {}),
    tax: {
      category,
      rate: category === "S" || category === "AE" ? (raw.vatRate ?? 5) : raw.vatRate,
    },
  };
}

/**
 * `tenant` supplies the seller/supplier identity, which Windward's per-invoice
 * payload does not carry (it's the tenant's own company, configured once per
 * deployment).
 */
export function toCanonical(raw: WindwardRawInvoice, tenant: WindwardTenantConfig): CanonicalInvoice {
  const lines = raw.lines.map(mapLine);

  const document: CanonicalInvoice = {
    profile: {
      jurisdiction: "AE",
      type: "SELF_BILLING",
      version: "1.0.4",
      specificationIdentifier: "urn:peppol:pint:selfbilling-1@ae-1",
      businessProcess: "urn:peppol:bis:selfbilling",
    },
    document: {
      type: "INVOICE",
      id: raw.invoiceNumber,
      uuid: randomUUID(),
      issueDate: raw.invoiceDate,
      dueDate: raw.dueDate,
      currency: raw.currencyCode,
      note: raw.notes,
    },
    transaction: {},
    seller: {
      endpoint: { scheme: "0235", value: tenant.seller.electronicAddress },
      legal: {
        name: tenant.seller.legalName,
        registrationType: "TL",
        registrationNumber: tenant.seller.legalRegistrationNumber,
        authorityName: tenant.seller.authorityName,
      },
      address: {
        line1: tenant.seller.addressLine1,
        city: tenant.seller.city,
        subdivision: tenant.seller.subdivision,
        countryCode: tenant.seller.countryCode,
      },
      vatNumber: tenant.seller.trn,
      taxIdentificationNumber: tenant.seller.tin,
    },
    buyer: {
      endpoint: { scheme: "0235", value: raw.customer.trn ?? "" },
      legal: { name: raw.customer.name },
      address: {
        line1: raw.customer.addressLine1,
        line2: raw.customer.addressLine2,
        city: raw.customer.city,
        subdivision: mapSubdivision(raw.customer.emirate),
        countryCode: raw.customer.countryCode ?? "AE",
      },
      vatNumber: raw.customer.trn,
      contact: {
        email: raw.customer.email,
        telephone: raw.customer.phone,
      },
    },
    references: raw.poNumber ? { purchaseOrder: raw.poNumber } : undefined,
    payment: raw.paymentMeansCode
      ? { meansCode: raw.paymentMeansCode, accountIdentifier: raw.paymentAccountIdentifier, terms: raw.paymentTerms }
      : raw.paymentTerms
        ? { terms: raw.paymentTerms }
        : undefined,
    lines,
    totals: {},
  };

  return document;
}
