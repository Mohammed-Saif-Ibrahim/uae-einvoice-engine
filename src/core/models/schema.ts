/**
 * Layer 1 — Schema validation.
 *
 * A Zod re-implementation of the canonical JSON Schema. This checks
 * structure, types, and basic cardinality only. It intentionally does NOT
 * enforce cross-field / conditional rules (TRN format, VAT-category/rate
 * relationships, registration-type dependencies, etc.) — those live in
 * `core/validation/businessRules.ts` (deliberately not enforced in JSON
 * Schema).
 *
 * Engine-derived (readOnly) fields are accepted as optional here because this
 * schema is reused both for adapter *input* (before calculation) and for the
 * *final* normalized document (after calculation).
 */
import { z } from "zod";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected ISO date (YYYY-MM-DD)");
const currencyCode = z.string().regex(/^[A-Z]{3}$/, "expected ISO 4217 3-letter currency code");
const countryCode = z.string().regex(/^[A-Z]{2}$/, "expected ISO 3166-1 alpha-2 country code");
const binaryFlagCode = z.string().regex(/^[01]{8}$/);

export const taxCategoryCodeSchema = z.enum(["S", "E", "O", "AE", "Z", "Ν"]);
export const frequencyCodeSchema = z.enum([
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
]);
export const registrationTypeSchema = z.enum(["TL", "EID", "PAS", "CD"]);
export const itemTypeSchema = z.enum(["G", "S", "B"]);
export const creditReasonCodeSchema = z.enum([
  "DL8.61.1.A",
  "DL8.61.1.B",
  "DL8.61.1.C",
  "DL8.61.1.D",
  "DL8.61.1.E",
  "VD",
]);

const profileSchema = z
  .object({
    jurisdiction: z.literal("AE"),
    type: z.literal("SELF_BILLING"),
    version: z.literal("1.0.4"),
    specificationIdentifier: z.literal("urn:peppol:pint:selfbilling-1@ae-1"),
    businessProcess: z.literal("urn:peppol:bis:selfbilling"),
    executionIdentifier: binaryFlagCode.optional(),
  })
  .strict();

const documentSchema = z
  .object({
    type: z.enum(["INVOICE", "CREDIT_NOTE"]),
    id: z.string().min(1),
    uuid: z.string().min(1),
    issueDate: isoDate,
    issueTime: z.string().optional(),
    dueDate: isoDate.optional(),
    taxPointDate: isoDate.optional(),
    currency: currencyCode,
    taxCurrency: currencyCode.optional(),
    note: z.array(z.string()).optional(),
    buyerReference: z.string().optional(),
    accountingCost: z.string().optional(),
    typeCode: z.string().optional(),
  })
  .strict();

const transactionSchema = z
  .object({
    freeTradeZone: z.boolean().optional().default(false),
    deemedSupply: z.boolean().optional().default(false),
    profitMarginScheme: z.boolean().optional().default(false),
    summaryInvoice: z.boolean().optional().default(false),
    continuousSupply: z.boolean().optional().default(false),
    disclosedAgentBilling: z.boolean().optional().default(false),
    ecommerce: z.boolean().optional().default(false),
    exports: z.boolean().optional().default(false),
    code: binaryFlagCode.optional(),
  })
  .strict();

const endpointSchema = z
  .object({
    value: z.string(),
    scheme: z.string(),
  })
  .strict();

const addressSchema = z
  .object({
    line1: z.string().optional(),
    line2: z.string().optional(),
    line3: z.string().optional(),
    city: z.string().optional(),
    subdivision: z.string().optional(),
    postalCode: z.string().optional(),
    countryCode,
  })
  .strict();

const legalSchema = z
  .object({
    name: z.string().optional(),
    registrationNumber: z.string().optional(),
    registrationType: registrationTypeSchema.optional(),
    authorityName: z.string().optional(),
    passportIssuingCountry: countryCode.optional(),
    legalForm: z.string().optional(),
  })
  .strict();

const contactSchema = z
  .object({
    name: z.string().optional(),
    telephone: z.string().optional(),
    email: z.string().email().optional(),
  })
  .strict();

const partySchema = z
  .object({
    endpoint: endpointSchema,
    identifier: z.string().optional(),
    identifierScheme: z.string().optional(),
    tradingName: z.string().optional(),
    legal: legalSchema,
    address: addressSchema,
    vatNumber: z.string().optional(),
    vatScheme: z.string().optional(),
    taxIdentificationNumber: z.string().optional(),
    contact: contactSchema.optional(),
  })
  .strict();

const payeeSchema = z
  .object({
    identifier: z.string().optional(),
    identifierScheme: z.string().optional(),
    name: z.string().optional(),
    legalRegistrationNumber: z.string().optional(),
    legalRegistrationScheme: z.string().optional(),
  })
  .strict();

const taxRepresentativeSchema = z
  .object({
    name: z.string().optional(),
    address: addressSchema.optional(),
    vatNumber: z.string().optional(),
    vatScheme: z.string().optional(),
  })
  .strict();

const attachmentSchema = z
  .object({
    id: z.string().optional(),
    description: z.string().optional(),
    url: z.string().optional(),
    filename: z.string().optional(),
    mimeType: z.string().optional(),
    contentBase64: z.string().optional(),
  })
  .strict();

const documentReferenceSchema = z
  .object({
    id: z.string(),
    issueDate: isoDate.optional(),
    documentTypeCode: z.string().optional(),
    description: z.string().optional(),
    attachment: attachmentSchema.optional(),
  })
  .strict();

const deliverySchema = z
  .object({
    actualDeliveryDate: isoDate.optional(),
    partyName: z.string().optional(),
    partyId: z.string().optional(),
    partyIdScheme: z.string().optional(),
    locationId: z.string().optional(),
    locationIdScheme: z.string().optional(),
    address: addressSchema.optional(),
  })
  .strict();

const referencesSchema = z
  .object({
    purchaseOrder: z.string().optional(),
    salesOrder: z.string().optional(),
    contract: z.string().optional(),
    despatchAdvice: z.string().optional(),
    receiptAdvice: z.string().optional(),
    project: z.string().optional(),
    precedingInvoice: documentReferenceSchema.optional(),
    customsReference: z.string().optional(),
    incoterms: z.string().optional(),
    additionalDocuments: z.array(documentReferenceSchema).optional(),
  })
  .strict();

const cardAccountSchema = z
  .object({
    primaryAccountNumber: z.string().min(1),
    network: z.string().optional(),
    holderName: z.string().optional(),
  })
  .strict();

const paymentSchema = z
  .object({
    meansCode: z.string().optional(),
    paymentId: z.string().optional(),
    accountIdentifier: z.string().optional(),
    accountName: z.string().optional(),
    bankIdentifier: z.string().optional(),
    terms: z.string().optional(),
    card: cardAccountSchema.optional(),
  })
  .strict();

const allowanceChargeReasonRefinement = <T extends { reasonCode?: string; reason?: string }>(
  data: T,
  ctx: z.RefinementCtx,
) => {
  if (!data.reasonCode && !data.reason) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "either reasonCode or reason is required",
      path: ["reasonCode"],
    });
  }
};

const lineAllowanceChargeSchema = z
  .object({
    reasonCode: z.string().optional(),
    reason: z.string().optional(),
    percentage: z.number().min(0).optional(),
    baseAmount: z.number().min(0).optional(),
    amount: z.number(),
  })
  .strict()
  .superRefine(allowanceChargeReasonRefinement);

const documentAllowanceChargeSchema = z
  .object({
    reasonCode: z.string().optional(),
    reason: z.string().optional(),
    percentage: z.number().min(0).optional(),
    baseAmount: z.number().min(0).optional(),
    amount: z.number(),
    taxCategory: taxCategoryCodeSchema,
    taxRate: z.number().min(0).optional(),
    taxExemptionReasonCode: z.string().optional(),
    taxExemptionReason: z.string().optional(),
  })
  .strict()
  .superRefine(allowanceChargeReasonRefinement);

const itemAdditionalPropertySchema = z
  .object({
    name: z.string(),
    value: z.string(),
  })
  .strict();

const itemSchema = z
  .object({
    name: z.string().min(1),
    description: z.string().optional(),
    type: itemTypeSchema.optional(),
    buyerItemId: z.string().optional(),
    sellerItemId: z.string().optional(),
    standardItemId: z.string().optional(),
    standardItemScheme: z.string().optional(),
    serviceAccountingCode: z.string().optional(),
    originCountry: countryCode.optional(),
    commodityClassification: z.string().optional(),
    commodityClassificationScheme: z.string().optional(),
    batchNumber: z.string().optional(),
    additionalItemProperties: z.array(itemAdditionalPropertySchema).optional(),
  })
  .strict();

const priceSchema = z
  .object({
    net: z.number(),
    gross: z.number().optional(),
    discount: z.number().optional(),
    baseQuantity: z.number().gt(0),
    unitCode: z.string().optional(),
  })
  .strict();

const lineTaxSchema = z
  .object({
    category: taxCategoryCodeSchema,
    rate: z.number().optional(),
    exemptionReasonCode: z.string().optional(),
    exemptionReason: z.string().optional(),
    amount: z.number().optional(),
    amountAED: z.number().optional(),
  })
  .strict();

const invoicePeriodSchema = z
  .object({
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    frequencyCode: frequencyCodeSchema.optional(),
  })
  .strict();

const orderLineReferenceSchema = z
  .object({
    lineId: z.string(),
    orderId: z.string().optional(),
  })
  .strict();

const lineSchema = z
  .object({
    id: z.string(),
    note: z.string().optional(),
    quantity: z.number(),
    unitCode: z.string(),
    netAmount: z.number().optional(),
    allowances: z.array(lineAllowanceChargeSchema).optional(),
    charges: z.array(lineAllowanceChargeSchema).optional(),
    item: itemSchema,
    price: priceSchema,
    tax: lineTaxSchema,
    amountPayableAED: z.number().optional(),
    invoicePeriod: invoicePeriodSchema.optional(),
    orderLineReference: orderLineReferenceSchema.optional(),
  })
  .strict();

const taxSubtotalSchema = z
  .object({
    category: taxCategoryCodeSchema,
    taxableAmount: z.number().optional(),
    taxAmount: z.number().optional(),
    rate: z.number().optional(),
    exemptionReasonCode: z.string().optional(),
    exemptionReason: z.string().optional(),
  })
  .strict();

const totalsSchema = z
  .object({
    lineExtensionAmount: z.number().optional(),
    allowanceTotalAmount: z.number().optional(),
    chargeTotalAmount: z.number().optional(),
    taxExclusiveAmount: z.number().optional(),
    taxAmount: z.number().optional(),
    taxInclusiveAmount: z.number().optional(),
    paidAmount: z.number().optional(),
    roundingAmount: z.number().optional(),
    payableAmount: z.number().optional(),
    taxInclusiveAmountAED: z.number().optional(),
    taxAmountAED: z.number().optional(),
  })
  .strict();

const creditNoteSchema = z
  .object({
    reasonCode: creditReasonCodeSchema,
    reason: z.string().optional(),
  })
  .strict();

const billingPeriodSchema = z
  .object({
    startDate: isoDate.optional(),
    endDate: isoDate.optional(),
    frequencyCode: frequencyCodeSchema.optional(),
  })
  .strict();

const currencyExchangeRateSchema = z
  .object({
    sourceCurrency: currencyCode,
    targetCurrency: z.literal("AED"),
    rate: z.number().gt(0),
  })
  .strict();

export const canonicalInvoiceSchema = z
  .object({
    profile: profileSchema,
    document: documentSchema,
    transaction: transactionSchema,
    seller: partySchema,
    buyer: partySchema,
    payee: payeeSchema.optional(),
    taxRepresentative: taxRepresentativeSchema.optional(),
    delivery: deliverySchema.optional(),
    references: referencesSchema.optional(),
    payment: paymentSchema.optional(),
    allowances: z.array(documentAllowanceChargeSchema).optional(),
    charges: z.array(documentAllowanceChargeSchema).optional(),
    lines: z.array(lineSchema).min(1),
    taxes: z.array(taxSubtotalSchema).optional(),
    totals: totalsSchema,
    attachments: z.array(attachmentSchema).optional(),
    creditNote: creditNoteSchema.optional(),
    billingPeriod: billingPeriodSchema.optional(),
    currencyExchangeRate: currencyExchangeRateSchema.optional(),
  })
  .strict();

export type CanonicalInvoiceParsed = z.infer<typeof canonicalInvoiceSchema>;
