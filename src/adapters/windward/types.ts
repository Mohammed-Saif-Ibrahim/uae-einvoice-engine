/**
 * Windward-native invoice shape. This is adapter-local: nothing outside
 * `adapters/windward/**` should ever import or reason about these types.
 * Field names are illustrative of a typical ERP/POS export and should be
 * reconciled against Windward's actual WebAPI schema before production use.
 */
export interface WindwardRawInvoice {
  invoiceNumber: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate?: string;
  currencyCode: string;
  /** UNCL4461 payment means code (e.g. "30" credit transfer, "55" debit card). */
  paymentMeansCode?: string;
  paymentAccountIdentifier?: string;

  customer: {
    name: string;
    trn?: string;
    addressLine1?: string;
    addressLine2?: string;
    city?: string;
    emirate?: string; // e.g. "Dubai", "Abu Dhabi" — needs mapping to AUH/DXB/...
    countryCode?: string;
    email?: string;
    phone?: string;
  };

  lines: Array<{
    lineNumber: string;
    description: string;
    sku?: string;
    quantity: number;
    unit?: string; // e.g. "EA", "HUR"
    unitPrice: number;
    discountAmount?: number;
    vatCode?: "STANDARD" | "ZERO" | "EXEMPT" | "OUT_OF_SCOPE" | "REVERSE_CHARGE";
    vatRate?: number;
  }>;

  paymentTerms?: string;
  poNumber?: string;
  notes?: string[];
}

/** Static tenant/company configuration the adapter needs but Windward itself won't supply per-invoice. */
export interface WindwardTenantConfig {
  seller: {
    legalName: string;
    trn: string;
    tin?: string;
    authorityName?: string;
    /** Legal registration identifier (BTAE-12), mandatory whenever electronicAddress uses the UAE scheme (0235) — see ibr-150-ae. */
    legalRegistrationNumber: string;
    addressLine1: string;
    city: string;
    subdivision: string; // AUH/DXB/SHJ/UAQ/FUJ/AJM/RAK
    countryCode: string; // "AE"
    electronicAddress: string; // TIN normally, per spec §10
  };
}
