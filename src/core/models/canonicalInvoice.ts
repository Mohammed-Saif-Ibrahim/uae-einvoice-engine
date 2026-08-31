/**
 * Canonical UAE E-Invoice Document model (v0.2).
 *
 * This mirrors the canonical JSON Schema field-for-field. It is deliberately
 * business-oriented rather than UBL-oriented: e.g. `seller.vatNumber`
 * instead of a UBL PartyTaxScheme path. The UBL mapping lives entirely in
 * `src/uae/xml`, so this model never has to change just because the wire
 * format does.
 *
 * Fields marked `readOnly` in the JSON Schema are ENGINE-DERIVED: adapters/callers
 * should not populate them on input. The pipeline computes and injects them.
 * They are typed as optional here for that reason (see `CanonicalInvoiceInput`
 * vs `CanonicalInvoiceFinal` below).
 */

export type Jurisdiction = "AE";
export type ProfileType = "SELF_BILLING";
export type DocumentType = "INVOICE" | "CREDIT_NOTE";
export type ItemType = "G" | "S" | "B";
export type RegistrationType = "TL" | "EID" | "PAS" | "CD";
export type TaxCategoryCode = "S" | "E" | "O" | "AE" | "Z" | "Ν"; // Ν = Greek capital Nu, not Latin N
export type FrequencyCode =
  | "DLY"
  | "WKY"
  | "Q15"
  | "MTH"
  | "Q45"
  | "Q60"
  | "QTR"
  | "YRL"
  | "HYR"
  | "OTH";
export type CreditReasonCode =
  | "DL8.61.1.A"
  | "DL8.61.1.B"
  | "DL8.61.1.C"
  | "DL8.61.1.D"
  | "DL8.61.1.E"
  | "VD";

export interface Profile {
  jurisdiction: Jurisdiction;
  type: ProfileType;
  version: "1.0.4";
  specificationIdentifier: "urn:peppol:pint:selfbilling-1@ae-1";
  businessProcess: "urn:peppol:bis:selfbilling";
  /** Derived 8-bit transaction code mirror kept for convenience; canonical source is `transaction.code`. */
  executionIdentifier?: string;
}

export interface DocumentInfo {
  type: DocumentType;
  id: string;
  /** UUID, BTAE-07. Structurally required per ibr-193-ae. */
  uuid: string;
  issueDate: string; // ISO date
  issueTime?: string;
  dueDate?: string;
  taxPointDate?: string;
  currency: string; // ISO 4217, 3 letters
  taxCurrency?: string;
  note?: string[];
  buyerReference?: string;
  accountingCost?: string;
  /** Engine-derived UBL InvoiceTypeCode/CreditNoteTypeCode (389/261/480/81). */
  typeCode?: string;
}

/** The eight UAE transaction-type flags that pack into BTAE-02. */
export interface Transaction {
  freeTradeZone?: boolean;
  deemedSupply?: boolean;
  profitMarginScheme?: boolean;
  summaryInvoice?: boolean;
  continuousSupply?: boolean;
  disclosedAgentBilling?: boolean;
  ecommerce?: boolean;
  exports?: boolean;
  /** Engine-derived 8-character '0'/'1' string, BTAE-02. */
  code?: string;
}

export interface Endpoint {
  value: string;
  scheme: string;
}

export interface Address {
  line1?: string;
  line2?: string;
  line3?: string;
  city?: string;
  /** Required when countryCode = AE; one of AUH/DXB/SHJ/UAQ/FUJ/AJM/RAK. */
  subdivision?: string;
  postalCode?: string;
  countryCode: string; // ISO 3166-1 alpha-2
}

export interface Legal {
  name?: string;
  registrationNumber?: string;
  registrationType?: RegistrationType;
  authorityName?: string;
  passportIssuingCountry?: string;
  legalForm?: string;
}

export interface Contact {
  name?: string;
  telephone?: string;
  email?: string;
}

export interface Party {
  endpoint: Endpoint;
  identifier?: string;
  identifierScheme?: string;
  tradingName?: string;
  legal: Legal;
  address: Address;
  vatNumber?: string;
  vatScheme?: string;
  taxIdentificationNumber?: string;
  contact?: Contact;
}

export interface Payee {
  identifier?: string;
  identifierScheme?: string;
  name?: string;
  legalRegistrationNumber?: string;
  legalRegistrationScheme?: string;
}

export interface TaxRepresentative {
  name?: string;
  address?: Address;
  vatNumber?: string;
  vatScheme?: string;
}

export interface Delivery {
  actualDeliveryDate?: string;
  partyName?: string;
  /** BTAE-23 */
  partyId?: string;
  partyIdScheme?: string;
  locationId?: string;
  locationIdScheme?: string;
  address?: Address;
}

export interface DocumentReference {
  id: string;
  issueDate?: string;
  documentTypeCode?: string;
  description?: string;
  attachment?: Attachment;
}

export interface References {
  purchaseOrder?: string;
  salesOrder?: string;
  contract?: string;
  despatchAdvice?: string;
  receiptAdvice?: string;
  project?: string;
  precedingInvoice?: DocumentReference;
  customsReference?: string;
  incoterms?: string;
  additionalDocuments?: DocumentReference[];
}

export interface CardAccount {
  primaryAccountNumber: string;
  network?: string;
  holderName?: string;
}

export interface Payment {
  meansCode?: string;
  paymentId?: string;
  accountIdentifier?: string;
  accountName?: string;
  bankIdentifier?: string;
  terms?: string;
  card?: CardAccount;
}

export interface AllowanceChargeBase {
  reasonCode?: string;
  reason?: string;
  percentage?: number;
  baseAmount?: number;
  amount: number;
}

/** Document-level allowance/charge: VAT category is mandatory. */
export interface DocumentAllowanceCharge extends AllowanceChargeBase {
  taxCategory: TaxCategoryCode;
  taxRate?: number;
  taxExemptionReasonCode?: string;
  taxExemptionReason?: string;
}

/** Line-level allowance/charge: no VAT category (it inherits the line's). */
export type LineAllowanceCharge = AllowanceChargeBase;

export interface ItemAdditionalProperty {
  name: string;
  value: string;
}

export interface Item {
  name: string;
  description?: string;
  type?: ItemType;
  buyerItemId?: string;
  sellerItemId?: string;
  standardItemId?: string;
  standardItemScheme?: string;
  serviceAccountingCode?: string;
  originCountry?: string;
  commodityClassification?: string;
  commodityClassificationScheme?: string;
  batchNumber?: string;
  additionalItemProperties?: ItemAdditionalProperty[];
}

export interface Price {
  net: number;
  gross?: number;
  discount?: number;
  baseQuantity: number;
  unitCode?: string;
}

export interface LineTax {
  category: TaxCategoryCode;
  rate?: number;
  exemptionReasonCode?: string;
  exemptionReason?: string;
  /** Engine-derived line VAT amount. */
  amount?: number;
  /** BTAE-08, engine-derived. */
  amountAED?: number;
}

export interface InvoicePeriod {
  startDate?: string;
  endDate?: string;
  frequencyCode?: FrequencyCode;
}

export interface OrderLineReference {
  lineId: string;
  orderId?: string;
}

export interface Line {
  id: string;
  note?: string;
  quantity: number;
  unitCode: string;
  /** Engine-derived net line amount. */
  netAmount?: number;
  allowances?: LineAllowanceCharge[];
  charges?: LineAllowanceCharge[];
  item: Item;
  price: Price;
  tax: LineTax;
  /** BTAE-10, engine-derived. */
  amountPayableAED?: number;
  invoicePeriod?: InvoicePeriod;
  orderLineReference?: OrderLineReference;
}

export interface TaxSubtotal {
  category: TaxCategoryCode;
  taxableAmount?: number;
  taxAmount?: number;
  rate?: number;
  exemptionReasonCode?: string;
  exemptionReason?: string;
}

export interface Totals {
  lineExtensionAmount?: number;
  allowanceTotalAmount?: number;
  chargeTotalAmount?: number;
  taxExclusiveAmount?: number;
  taxAmount?: number;
  taxInclusiveAmount?: number;
  paidAmount?: number;
  roundingAmount?: number;
  payableAmount?: number;
  taxInclusiveAmountAED?: number;
  /** IBT-111, engine-derived when tax accounting currency AED != document currency. */
  taxAmountAED?: number;
}

export interface Attachment {
  id?: string;
  description?: string;
  url?: string;
  filename?: string;
  mimeType?: string;
  contentBase64?: string;
}

export interface CreditNoteInfo {
  reasonCode: CreditReasonCode;
  reason?: string;
}

export interface BillingPeriod {
  startDate?: string;
  endDate?: string;
  frequencyCode?: FrequencyCode;
}

export interface CurrencyExchangeRate {
  sourceCurrency: string;
  targetCurrency: "AED";
  rate: number;
}

/**
 * The full canonical document. `CanonicalInvoiceInput` is what adapters/callers
 * build (engine-derived fields optional/absent). `CanonicalInvoiceFinal` is what
 * the pipeline produces after normalization + calculation (derived fields filled in).
 */
export interface CanonicalInvoice {
  profile: Profile;
  document: DocumentInfo;
  transaction: Transaction;
  seller: Party;
  buyer: Party;
  payee?: Payee;
  taxRepresentative?: TaxRepresentative;
  delivery?: Delivery;
  references?: References;
  payment?: Payment;
  allowances?: DocumentAllowanceCharge[];
  charges?: DocumentAllowanceCharge[];
  lines: Line[];
  taxes?: TaxSubtotal[];
  totals: Totals;
  attachments?: Attachment[];
  creditNote?: CreditNoteInfo;
  billingPeriod?: BillingPeriod;
  currencyExchangeRate?: CurrencyExchangeRate;
}

/** Alias used at the adapter boundary: totals/taxes/derived fields may be partial or absent. */
export type CanonicalInvoiceInput = CanonicalInvoice;
