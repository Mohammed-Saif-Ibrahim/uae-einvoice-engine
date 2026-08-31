/**
 * Code-list registry (spec §36).
 *
 * The supplied ZIP ships ~18 Genericode files per document type
 * (Aligned-TaxCategoryCodes, Aligned-TaxExemptionCodes, CreditReason, FreqBilling,
 * GoodsType, ICD, ISO3166, ISO4217, ItemType, MimeCode, UNCL1001, UNCL1153,
 * UNCL4461, UNCL5189, UNCL7143, UNCL7161, UNECERec20, eas, transactiontype).
 *
 * This module holds the subset the engine actively validates against today.
 * It's intentionally data (plain objects/arrays), not scattered enum literals,
 * so it can later be swapped for a versioned DB-backed registry without
 * touching the validators that consume it.
 */

export const AE_ADDRESS_SUBDIVISIONS = ["AUH", "DXB", "SHJ", "UAQ", "FUJ", "AJM", "RAK"] as const;

export const TAX_CATEGORY_CODES = {
  S: "Standard rate",
  E: "Exempt from tax",
  O: "Outside scope / Not subject",
  AE: "Reverse charge",
  Z: "Zero rated",
  Ν: "Standard-rate additional VAT", // Greek capital Nu — preserve exact code point
} as const;

export const UAE_STANDARD_VAT_RATE = 5;

export const TAX_EXEMPTION_REASON_CODES = [
  "DL8.46.1",
  "DL8.46.2",
  "DL8.46.3",
  "DL8.46.4",
] as const;

export const CREDIT_REASON_CODES = {
  "DL8.61.1.A": "Supply cancelled",
  "DL8.61.1.B": "Tax treatment changed",
  "DL8.61.1.C": "Consideration altered",
  "DL8.61.1.D": "Goods/services returned",
  "DL8.61.1.E": "Tax charged/treatment applied in error",
  VD: "Volume discount",
} as const;

export const REGISTRATION_TYPE_CODES = {
  TL: "Commercial / Trade License",
  EID: "Emirates ID",
  PAS: "Passport",
  CD: "Cabinet Decision",
} as const;

export const ITEM_TYPE_CODES = {
  G: "Goods",
  S: "Services",
  B: "Both",
} as const;

export const FREQUENCY_CODES = [
  "DLY",
  "WKY",
  "Q15",
  "MTH",
  "Q45",
  "Q60",
  "QTR",
  "YRL",
  "HYR",
  "OTH",
] as const;

/** Document type UBL codes per spec §1 / §31 (self-billing profile vs. out-of-scope). */
export const DOCUMENT_TYPE_CODES = {
  SELF_BILLING: { INVOICE: "389", CREDIT_NOTE: "261" },
  OUT_OF_SCOPE: { INVOICE: "480", CREDIT_NOTE: "81" },
} as const;

/** Reverse-charge / standard item identification scheme (spec §23). */
export const REVERSE_CHARGE_ITEM_ID_SCHEME = "0160";

/** UAE electronic address scheme (spec §10). */
export const UAE_ENDPOINT_SCHEME = "0235";

/** Special endpoint identifiers the engine derives from transaction context (spec §13). */
export const SPECIAL_ENDPOINTS = {
  DEEMED_SUPPLY: "9900000097",
  EXPORT_NOT_PEPPOL_REGISTERED: "9900000099",
  BUYER_NOT_SUBJECT_TO_UAE_EINVOICING: "9900000098",
} as const;

/** UAE TRN: 15 numeric digits, starts with 1, ends with 03 (ibr-132-ae). */
export const TRN_PATTERN = /^1\d{12}03$/;

/** UAE TIN: 10 numeric digits, starts with 1 (ibr-148-ae). */
export const TIN_PATTERN = /^1\d{9}$/;

/** Payment means codes seen in the supplied generic code list (spec §15); 30 = credit transfer. */
export const PAYMENT_MEANS_CODES = ["1", "10", "20", "21", "30", "49", "54", "55", "68"] as const;
export const PAYMENT_MEANS_CREDIT_TRANSFER = "30";

export const MIME_TYPE_CODES = [
  "application/pdf",
  "application/xml",
  "text/csv",
  "image/jpeg",
  "image/png",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
] as const;

export function isValidTaxCategoryCode(code: string): code is keyof typeof TAX_CATEGORY_CODES {
  return code in TAX_CATEGORY_CODES;
}

export function isValidExemptionReasonCode(code: string): boolean {
  return (TAX_EXEMPTION_REASON_CODES as readonly string[]).includes(code);
}

export function isValidCreditReasonCode(code: string): code is keyof typeof CREDIT_REASON_CODES {
  return code in CREDIT_REASON_CODES;
}

export function isValidRegistrationType(code: string): code is keyof typeof REGISTRATION_TYPE_CODES {
  return code in REGISTRATION_TYPE_CODES;
}

export function isValidAeSubdivision(code: string): boolean {
  return (AE_ADDRESS_SUBDIVISIONS as readonly string[]).includes(code);
}

export function isValidFrequencyCode(code: string): boolean {
  return (FREQUENCY_CODES as readonly string[]).includes(code);
}

export function isValidMimeType(code: string): boolean {
  return (MIME_TYPE_CODES as readonly string[]).includes(code);
}

/** Resolves the UBL document type code for a given profile + document type (spec §1/§4/§31). */
export function resolveDocumentTypeCode(
  profile: "SELF_BILLING" | "OUT_OF_SCOPE",
  documentType: "INVOICE" | "CREDIT_NOTE",
): string {
  return DOCUMENT_TYPE_CODES[profile][documentType];
}
