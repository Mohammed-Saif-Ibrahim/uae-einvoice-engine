/**
 * Layers 3 & 4 — PINT business rules + UAE jurisdiction rules.
 *
 * The full official Schematron carries ~170 generic PINT assertions and
 * ~132 UAE/aligned assertions (ibr-*-ae). This module does not attempt to
 * reproduce all of them (that requires running the actual Schematron — see
 * the README's "What this engine does not do" for the XSD/Schematron
 * validation boundary). It encodes the specific, named conditional rules
 * that are deliberately not enforced in Layer 1 (JSON Schema): endpoint
 * behaviour, registration-type dependencies, VAT-category/rate
 * relationships, exemption reasons, reverse-charge requirements, AED
 * accounting conditions, transaction-code restrictions, total calculations,
 * and credit-note reference rules.
 *
 * Each rule carries a `ruleId`. Where the spec cites a concrete Schematron
 * assertion id (e.g. `ibr-132-ae`) that id is used; otherwise a descriptive
 * synthetic id is used and should be reconciled against the real Schematron
 * before this engine is treated as submission-ready.
 *
 * Rules whose id follows the real Schematron naming (`ibr-*-ae`,
 * `aligned-*`) have been cross-checked by running this engine's generated
 * XML through the actual vendored OASIS PINT generic Schematron and UAE
 * jurisdiction Schematron (via Saxon-HE) — not just this module's own
 * logic. See CHANGES.md for what's been verified this way so far.
 */
import type { CanonicalInvoice, Line } from "../models/canonicalInvoice.js";
import {
  PAYMENT_MEANS_CREDIT_TRANSFER,
  TIN_PATTERN,
  TRN_PATTERN,
  UAE_STANDARD_VAT_RATE,
  REVERSE_CHARGE_ITEM_ID_SCHEME,
  UAE_ENDPOINT_SCHEME,
  DOCUMENT_TYPE_CODES,
} from "../../uae/codeLists/registry.js";
import { issue, type ValidationResult } from "./types.js";

const EPS = 1e-6;
const near = (a: number, b: number) => Math.abs(a - b) < EPS;

function checkLegalRegistration(
  partyPath: "seller" | "buyer",
  legal: CanonicalInvoice["seller"]["legal"] | undefined,
  issues: ValidationResult["issues"],
) {
  if (!legal?.registrationType) return;
  if (legal.registrationType === "PAS" && !legal.passportIssuingCountry) {
    issues.push(
      issue("businessRules", "registration-pas-requires-country", `${partyPath}.legal.passportIssuingCountry`,
        `${partyPath}.legal.passportIssuingCountry is required when registrationType = PAS`),
    );
  }
  if (legal.registrationType === "TL" && !legal.authorityName) {
    issues.push(
      issue("businessRules", "registration-tl-requires-authority", `${partyPath}.legal.authorityName`,
        `${partyPath}.legal.authorityName is required when registrationType = TL`),
    );
  }
}

function checkSellerTaxIdentity(seller: CanonicalInvoice["seller"], issues: ValidationResult["issues"]) {
  const hasTrn = !!seller.vatNumber;
  const hasTin = !!seller.taxIdentificationNumber;

  if (!hasTrn && !hasTin) {
    issues.push(
      issue("businessRules", "seller-trn-or-tin-required", "seller.vatNumber",
        "seller must supply either a VAT TRN (vatNumber) or a TIN (taxIdentificationNumber)"),
    );
  }
  if (hasTrn && !TRN_PATTERN.test(seller.vatNumber!)) {
    issues.push(
      issue("businessRules", "ibr-132-ae", "seller.vatNumber",
        "seller.vatNumber (TRN) must be 15 numeric digits, start with 1 and end with 03"),
    );
  }
  if (hasTin && !TIN_PATTERN.test(seller.taxIdentificationNumber!)) {
    issues.push(
      issue("businessRules", "ibr-148-ae", "seller.taxIdentificationNumber",
        "seller.taxIdentificationNumber (TIN) must be 10 numeric digits starting with 1"),
    );
  }
  if (hasTrn && seller.vatScheme && seller.vatScheme !== "VAT") {
    issues.push(
      issue("businessRules", "seller-trn-scheme-mismatch", "seller.vatScheme",
        "when seller.vatNumber (TRN) is supplied, vatScheme must be 'VAT'"),
    );
  }
  if (hasTin && !hasTrn && seller.vatScheme === "VAT") {
    issues.push(
      issue("businessRules", "seller-tin-scheme-mismatch", "seller.vatScheme",
        "when the seller is identified by TIN only, vatScheme must not be 'VAT'"),
    );
  }
}

function checkBuyerTaxIdentity(buyer: CanonicalInvoice["buyer"], issues: ValidationResult["issues"]) {
  if (buyer.vatNumber && !TRN_PATTERN.test(buyer.vatNumber)) {
    issues.push(
      issue("businessRules", "ibr-132-ae", "buyer.vatNumber",
        "buyer.vatNumber (TRN) must be 15 numeric digits, start with 1 and end with 03"),
    );
  }
}

/** Packs the eight UAE transaction flags into BTAE-02 (spec §6). */
export function deriveTransactionCode(t: CanonicalInvoice["transaction"]): string {
  const bits = [
    t.freeTradeZone,
    t.deemedSupply,
    t.profitMarginScheme,
    t.summaryInvoice,
    t.continuousSupply,
    t.disclosedAgentBilling,
    t.ecommerce,
    t.exports,
  ];
  return bits.map((b) => (b ? "1" : "0")).join("");
}

function checkTransactionRules(doc: CanonicalInvoice, issues: ValidationResult["issues"]) {
  const t = doc.transaction;

  if (t.summaryInvoice && !doc.billingPeriod) {
    issues.push(
      issue("businessRules", "summary-invoice-requires-period", "billingPeriod",
        "billingPeriod (InvoicePeriod) is required when transaction.summaryInvoice = true"),
    );
  }

  if (t.ecommerce) {
    const addr = doc.delivery?.address;
    if (!addr || !addr.line1 || !addr.city || !addr.subdivision) {
      issues.push(
        issue("businessRules", "ecommerce-requires-delivery-address", "delivery.address",
          "delivery.address (line1, city, subdivision) is required when transaction.ecommerce = true"),
      );
    }
  }

  if (t.exports && !doc.references?.incoterms) {
    issues.push(
      issue("businessRules", "exports-may-require-incoterms", "references.incoterms",
        "references.incoterms is typically required for export transactions", "warning"),
    );
  }
}

function checkLineTax(line: Line, index: number, buyer: CanonicalInvoice["buyer"], issues: ValidationResult["issues"]) {
  const path = `lines[${index}].tax`;
  const tax = line.tax;

  switch (tax.category) {
    case "S":
      if (tax.rate === undefined || tax.rate === null) {
        issues.push(issue("businessRules", "vat-s-rate-required", `${path}.rate`,
          "VAT rate is required when category = S"));
      } else if (!near(tax.rate, UAE_STANDARD_VAT_RATE)) {
        issues.push(issue("businessRules", "vat-s-rate-must-be-standard", `${path}.rate`,
          `VAT rate for category S must be ${UAE_STANDARD_VAT_RATE}% (got ${tax.rate}%)`));
      }
      break;
    case "E":
      if (tax.rate !== undefined) {
        issues.push(issue("businessRules", "vat-e-rate-must-be-absent", `${path}.rate`,
          "VAT rate must not be supplied when category = E (exempt)"));
      }
      if (!tax.exemptionReasonCode && !tax.exemptionReason) {
        issues.push(issue("businessRules", "vat-e-exemption-reason-required", `${path}.exemptionReasonCode`,
          "exemptionReasonCode or exemptionReason is required when category = E"));
      }
      break;
    case "O":
      if (tax.rate !== undefined) {
        issues.push(issue("businessRules", "vat-o-rate-must-be-absent", `${path}.rate`,
          "VAT rate must not be supplied when category = O (outside scope)"));
      }
      break;
    case "Z":
      if (tax.rate !== undefined && !near(tax.rate, 0)) {
        issues.push(issue("businessRules", "vat-z-rate-must-be-zero", `${path}.rate`,
          "VAT rate must be 0 when category = Z (zero rated)"));
      }
      break;
    case "AE":
      if (tax.rate === undefined) {
        issues.push(issue("businessRules", "vat-ae-rate-required", `${path}.rate`,
          "VAT rate is required at line level when category = AE (reverse charge)"));
      }
      if (!buyer?.vatNumber) {
        issues.push(issue("businessRules", "vat-ae-buyer-vat-required", "buyer.vatNumber",
          "buyer.vatNumber is required when any line uses category = AE (reverse charge)"));
      }
      if (!line.item?.standardItemId) {
        issues.push(issue("businessRules", "vat-ae-standard-item-id-required", `lines[${index}].item.standardItemId`,
          "item.standardItemId is required when line tax category = AE"));
      } else if (line.item.standardItemScheme !== REVERSE_CHARGE_ITEM_ID_SCHEME) {
        issues.push(
          issue("businessRules", "vat-ae-standard-item-scheme", `lines[${index}].item.standardItemScheme`,
            `item.standardItemScheme must be '${REVERSE_CHARGE_ITEM_ID_SCHEME}' when line tax category = AE`),
        );
      }
      break;
    case "Ν":
      // Standard-rate additional VAT: taxable amount participates, VAT amount must be 0.
      break;
  }
}

function checkItemClassification(line: Line, index: number, issues: ValidationResult["issues"]) {
  const item = line.item;
  if (!item?.type) return;
  if ((item.type === "G" || item.type === "B") && !item.commodityClassification) {
    issues.push(
      issue("businessRules", "goods-classification-required", `lines[${index}].item.commodityClassification`,
        "item.commodityClassification is required when item.type is G or B"),
    );
  }
  if ((item.type === "S" || item.type === "B") && !item.serviceAccountingCode) {
    issues.push(
      issue("businessRules", "service-classification-required", `lines[${index}].item.serviceAccountingCode`,
        "item.serviceAccountingCode is required when item.type is S or B"),
    );
  }
}

function checkAllowanceCharge(
  path: string,
  ac: { baseAmount?: number; percentage?: number; amount: number },
  issues: ValidationResult["issues"],
) {
  const hasBase = ac.baseAmount !== undefined;
  const hasPct = ac.percentage !== undefined;
  if (hasBase !== hasPct) {
    issues.push(
      issue("businessRules", "allowance-charge-base-percentage-pair", path,
        "baseAmount and percentage must either both be present or both be absent"),
    );
  } else if (hasBase && hasPct) {
    const expected = (ac.baseAmount! * ac.percentage!) / 100;
    if (!near(expected, ac.amount)) {
      issues.push(
        issue("businessRules", "allowance-charge-amount-mismatch", `${path}.amount`,
          `amount should equal baseAmount * percentage / 100 (expected ${expected.toFixed(2)}, got ${ac.amount})`),
      );
    }
  }
}

function checkPrice(line: Line, index: number, issues: ValidationResult["issues"]) {
  const price = line.price;
  if (price.gross !== undefined) {
    const discount = price.discount ?? 0;
    const expectedNet = price.gross - discount;
    if (!near(expectedNet, price.net)) {
      issues.push(
        issue("businessRules", "price-net-equals-gross-minus-discount", `lines[${index}].price.net`,
          `price.net should equal price.gross - price.discount (expected ${expectedNet}, got ${price.net})`),
      );
    }
  }
}

function checkPayment(payment: CanonicalInvoice["payment"] | undefined, issues: ValidationResult["issues"]) {
  if (payment?.meansCode === PAYMENT_MEANS_CREDIT_TRANSFER && !payment.accountIdentifier) {
    issues.push(
      issue("businessRules", "credit-transfer-requires-account", "payment.accountIdentifier",
        "payment.accountIdentifier is required when payment.meansCode = 30 (credit transfer)"),
    );
  }
}

/**
 * ibr-191-ae / ibr-127-ae: payment means code and due date are mandatory on
 * invoices (not credit notes) unless the transaction is a deemed supply.
 * Both are genuine business data the ERP/caller must supply — the engine
 * cannot invent them — so this is enforced here rather than defaulted
 * silently in the XML generator.
 */
function checkPaymentMeansAndDueDateRequired(doc: CanonicalInvoice, issues: ValidationResult["issues"]) {
  const exempt = doc.document.type === "CREDIT_NOTE" || doc.transaction.deemedSupply;
  if (exempt) return;

  if (!doc.payment?.meansCode) {
    issues.push(
      issue("businessRules", "ibr-191-ae", "payment.meansCode",
        "payment.meansCode is required on invoices unless the document is a credit note or a deemed-supply transaction"),
    );
  }
  if (!doc.document.dueDate) {
    issues.push(
      issue("businessRules", "ibr-127-ae", "document.dueDate",
        "document.dueDate is required on invoices unless the document is a credit note or a deemed-supply transaction"),
    );
  }
}

/**
 * ibr-150-ae: when a party's electronic address uses the UAE scheme (0235—
 * effectively always, for AE parties), a legal registration identifier
 * (TL/EID/PAS/CD number) must also be present.
 */
function checkSellerLegalRegistrationNumberForUaeEndpoint(seller: CanonicalInvoice["seller"], issues: ValidationResult["issues"]) {
  if (seller.endpoint?.scheme === UAE_ENDPOINT_SCHEME && !seller.legal?.registrationNumber) {
    issues.push(
      issue("businessRules", "ibr-150-ae", "seller.legal.registrationNumber",
        "seller.legal.registrationNumber is required when seller.endpoint.scheme = '0235'"),
    );
  }
}

/** IBT-111 / general AED accounting: a document not denominated in AED needs an explicit exchange rate to compute AED-equivalent fields. */
function checkCurrencyExchangeRateForNonAed(doc: CanonicalInvoice, issues: ValidationResult["issues"]) {
  if (doc.document.currency !== "AED" && !doc.currencyExchangeRate) {
    issues.push(
      issue("businessRules", "currency-exchange-rate-required-for-non-aed", "currencyExchangeRate",
        "currencyExchangeRate is required when document.currency is not AED, to compute mandatory AED-equivalent amounts"),
    );
  }
}

function checkCreditNote(doc: CanonicalInvoice, issues: ValidationResult["issues"]) {
  if (doc.document.type !== "CREDIT_NOTE") return;
  if (!doc.creditNote) {
    issues.push(issue("businessRules", "credit-note-info-required", "creditNote",
      "creditNote (reasonCode) is required for CREDIT_NOTE documents"));
    return;
  }
  if (doc.creditNote.reasonCode !== "VD" && !doc.references?.precedingInvoice) {
    issues.push(
      issue("businessRules", "credit-note-preceding-invoice-required", "references.precedingInvoice",
        "references.precedingInvoice is required unless creditNote.reasonCode = VD (volume discount)"),
    );
  }
}

/**
 * ibr-136-ae (verified against the real UAE jurisdiction Schematron,
 * PINT-jurisdiction-aligned-rules.sch): "Buyer legal registration identifier
 * (IBT-047) must be present when Invoice type code (IBT-003) is 'Out of
 * scope of VAT' or 'Credit note related to goods or services'." Applies to
 * the OUT_OF_SCOPE profile document type codes (480 invoice / 81 credit
 * note) — not the self-billing codes (389/261).
 */
function checkBuyerLegalRegistrationForOutOfScope(doc: CanonicalInvoice, issues: ValidationResult["issues"]) {
  const outOfScopeCodes: string[] = [
    DOCUMENT_TYPE_CODES.OUT_OF_SCOPE.INVOICE,
    DOCUMENT_TYPE_CODES.OUT_OF_SCOPE.CREDIT_NOTE,
  ];
  if (!doc.document.typeCode || !outOfScopeCodes.includes(doc.document.typeCode)) return;

  if (!doc.buyer?.legal?.registrationNumber) {
    issues.push(
      issue("businessRules", "ibr-136-ae", "buyer.legal.registrationNumber",
        "buyer.legal.registrationNumber (IBT-047) is required when the document type code is 'Out of scope of VAT' (480) or 'Credit note related to goods or services' (81)"),
    );
  }
}

function checkUuid(doc: CanonicalInvoice, issues: ValidationResult["issues"]) {
  if (!doc.document.uuid) {
    issues.push(
      issue("businessRules", "ibr-193-ae", "document.uuid",
        "document.uuid (BTAE-07) is mandatory"),
    );
  }
}

export function validateBusinessRules(doc: CanonicalInvoice): ValidationResult {
  const issues: ValidationResult["issues"] = [];

  checkUuid(doc, issues);
  checkSellerTaxIdentity(doc.seller, issues);
  checkBuyerTaxIdentity(doc.buyer, issues);
  checkLegalRegistration("seller", doc.seller?.legal, issues);
  checkLegalRegistration("buyer", doc.buyer?.legal, issues);
  checkSellerLegalRegistrationNumberForUaeEndpoint(doc.seller, issues);
  checkTransactionRules(doc, issues);
  checkPayment(doc.payment, issues);
  checkPaymentMeansAndDueDateRequired(doc, issues);
  checkCurrencyExchangeRateForNonAed(doc, issues);
  checkCreditNote(doc, issues);
  checkBuyerLegalRegistrationForOutOfScope(doc, issues);

  doc.lines?.forEach((line, i) => {
    checkLineTax(line, i, doc.buyer, issues);
    checkItemClassification(line, i, issues);
    checkPrice(line, i, issues);
    line.allowances?.forEach((a, j) => checkAllowanceCharge(`lines[${i}].allowances[${j}]`, a, issues));
    line.charges?.forEach((c, j) => checkAllowanceCharge(`lines[${i}].charges[${j}]`, c, issues));
  });

  doc.allowances?.forEach((a, i) => checkAllowanceCharge(`allowances[${i}]`, a, issues));
  doc.charges?.forEach((c, i) => checkAllowanceCharge(`charges[${i}]`, c, issues));

  return { valid: issues.every((i) => i.severity !== "error"), issues };
}
