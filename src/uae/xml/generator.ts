/**
 * PINT-AE UBL XML generator (spec §3 "UBL mapping belongs in the XML
 * generation layer", §44).
 *
 * IMPORTANT BOUNDARY (see README.md "What this engine does not do"):
 * this produces structurally-correct, PINT-AE-flavoured UBL 2.1 XML covering
 * the core Invoice/CreditNote elements the canonical model tracks. It is a
 * mapping skeleton, not a byte-for-byte replica of the full PINT/UAE XSD +
 * Schematron output. Before anything generated here is submitted to an ASP,
 * run it through the actual XSD and Schematron files from the PINT AE
 * Self-Billing 1.0.4 package (Layer 1/3/4 of the validation pipeline in
 * spec §38) — this repo does not vendor those files.
 */
import { create } from "xmlbuilder2";
import type { CanonicalInvoice, Line, Party } from "../../core/models/canonicalInvoice.js";
import { resolveDocumentTypeCodeFor } from "../profile.js";
import { resolveSpecialBuyerEndpoint } from "../endpointResolver.js";

const NS = {
  root: "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2",
  rootCreditNote: "urn:oasis:names:specification:ubl:schema:xsd:CreditNote-2",
  cac: "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2",
  cbc: "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2",
};

function partyBlock(party: Party) {
  return {
    "cac:PartyIdentification": party.identifier
      ? { "cbc:ID": { "#": party.identifier, "@schemeID": party.identifierScheme } }
      : undefined,
    "cac:PartyName": party.tradingName ? { "cbc:Name": party.tradingName } : undefined,
    "cac:PostalAddress": {
      "cbc:StreetName": party.address.line1,
      "cbc:AdditionalStreetName": party.address.line2,
      "cbc:CityName": party.address.city,
      "cbc:PostalZone": party.address.postalCode,
      // NOTE: CountrySubentity is a basic component (cbc:), not an aggregate
      // (cac:) — using the wrong prefix silently fails UAE address rules
      // ibr-143-ae/ibr-144-ae (their XPath tests look for cbc:CountrySubentity
      // specifically), confirmed against the vendored official example XML.
      "cbc:CountrySubentity": party.address.subdivision,
      "cac:Country": { "cbc:IdentificationCode": party.address.countryCode },
    },
    "cac:PartyTaxScheme": party.vatNumber
      ? {
          "cbc:CompanyID": party.vatNumber,
          "cac:TaxScheme": { "cbc:ID": "VAT" },
        }
      : party.taxIdentificationNumber
        ? {
            "cbc:CompanyID": party.taxIdentificationNumber,
            "cac:TaxScheme": { "cbc:ID": "TIN" },
          }
        : undefined,
    "cac:PartyLegalEntity": {
      "cbc:RegistrationName": party.legal.name,
      "cbc:CompanyID": party.legal.registrationNumber
        ? {
            "#": party.legal.registrationNumber,
            // Confirmed against the vendored official example XML: the
            // registration-type code (TL/EID/PAS/CD) belongs in
            // schemeAgencyID, NOT schemeID (schemeID is reserved for ISO
            // 6523 ICD codes — ibr-cl-11 — which this model doesn't carry).
            // schemeAgencyName carries the issuing authority name for TL,
            // or the passport-issuing country for PAS (ibr-173-ae).
            "@schemeAgencyID": party.legal.registrationType,
            "@schemeAgencyName":
              party.legal.registrationType === "PAS" ? party.legal.passportIssuingCountry : party.legal.authorityName,
          }
        : undefined,
    },
    "cac:Contact": party.contact
      ? {
          "cbc:Name": party.contact.name,
          "cbc:Telephone": party.contact.telephone,
          "cbc:ElectronicMail": party.contact.email,
        }
      : undefined,
  };
}

function endpointBlock(scheme: string, value: string) {
  return { "#": value, "@schemeID": scheme };
}

function invoiceLineBlock(line: Line, isCreditNote: boolean, currency: string) {
  const quantityTag = isCreditNote ? "cbc:CreditedQuantity" : "cbc:InvoicedQuantity";

  // UAE rule ibr-126-ae: Price Details must always disclose base quantity AND
  // gross price (via a nested AllowanceCharge base/amount pair), even when no
  // discount applies. When the canonical model doesn't supply an explicit
  // gross price, we derive one from net + discount (default discount 0) —
  // this is a lossless disclosure of the same net price, not fabricated data;
  // aligned-ibrp-004 requires net = gross - discount, which holds by
  // construction here.
  const discount = line.price.discount ?? 0;
  const gross = line.price.gross ?? line.price.net + discount;

  return {
    "cbc:ID": line.id,
    "cbc:Note": line.note,
    [quantityTag]: { "#": line.quantity, "@unitCode": line.unitCode },
    "cbc:LineExtensionAmount": { "#": line.netAmount, "@currencyID": currency },
    "cac:InvoicePeriod": line.invoicePeriod
      ? {
          "cbc:StartDate": line.invoicePeriod.startDate,
          "cbc:EndDate": line.invoicePeriod.endDate,
          "cbc:DescriptionCode": line.invoicePeriod.frequencyCode,
        }
      : undefined,
    "cac:OrderLineReference": line.orderLineReference
      ? {
          "cbc:LineID": line.orderLineReference.lineId,
          "cac:OrderReference": line.orderLineReference.orderId ? { "cbc:ID": line.orderLineReference.orderId } : undefined,
        }
      : undefined,
    "cac:AllowanceCharge": [
      ...(line.allowances ?? []).map((a) => lineAllowanceChargeBlock(a, false, currency)),
      ...(line.charges ?? []).map((c) => lineAllowanceChargeBlock(c, true, currency)),
    ],
    "cac:Item": {
      // UAE rule ibr-125-ae: item description is mandatory. Falling back to
      // the (always-required) item name when no separate description was
      // supplied keeps this element non-empty without inventing new content.
      "cbc:Description": line.item.description ?? line.item.name,
      "cbc:Name": line.item.name,
      "cac:BuyersItemIdentification": line.item.buyerItemId ? { "cbc:ID": line.item.buyerItemId } : undefined,
      "cac:SellersItemIdentification": line.item.sellerItemId ? { "cbc:ID": line.item.sellerItemId } : undefined,
      "cac:StandardItemIdentification": line.item.standardItemId
        ? { "cbc:ID": { "#": line.item.standardItemId, "@schemeID": line.item.standardItemScheme } }
        : undefined,
      "cac:OriginCountry": line.item.originCountry ? { "cbc:IdentificationCode": line.item.originCountry } : undefined,
      "cac:CommodityClassification": line.item.commodityClassification
        ? { "cbc:ItemClassificationCode": line.item.commodityClassification }
        : undefined,
      "cac:ClassifiedTaxCategory": {
        "cbc:ID": line.tax.category,
        "cbc:Percent": line.tax.rate,
        "cac:TaxScheme": { "cbc:ID": "VAT" },
      },
      "cac:AdditionalItemProperty": (line.item.additionalItemProperties ?? []).map((p) => ({
        "cbc:Name": p.name,
        "cbc:Value": p.value,
      })),
    },
    "cac:Price": {
      "cbc:PriceAmount": { "#": line.price.net, "@currencyID": currency },
      "cbc:BaseQuantity": { "#": line.price.baseQuantity, "@unitCode": line.unitCode },
      "cac:AllowanceCharge": {
        "cbc:ChargeIndicator": false,
        "cbc:Amount": { "#": discount, "@currencyID": currency },
        "cbc:BaseAmount": { "#": gross, "@currencyID": currency },
      },
    },
    // BTAE-10 / BTAE-08: mandatory whenever line VAT information is present
    // (ibr-104-ae / ibr-194-ae). Only omitted if the calculation layer could
    // not derive an AED amount at all (foreign-currency document with no
    // exchange rate supplied) — see `resolveAedRate` in the calculator.
    "cac:ItemPriceExtension":
      line.amountPayableAED !== undefined
        ? {
            "cbc:Amount": { "#": line.amountPayableAED, "@currencyID": "AED" },
            "cac:TaxTotal": line.tax.amountAED !== undefined ? { "cbc:TaxAmount": { "#": line.tax.amountAED, "@currencyID": "AED" } } : undefined,
          }
        : undefined,
  };
}

function lineAllowanceChargeBlock(
  ac: { reasonCode?: string; reason?: string; percentage?: number; baseAmount?: number; amount: number },
  isCharge: boolean,
  currency: string,
) {
  return {
    "cbc:ChargeIndicator": isCharge,
    "cbc:AllowanceChargeReasonCode": ac.reasonCode,
    "cbc:AllowanceChargeReason": ac.reason,
    "cbc:MultiplierFactorNumeric": ac.percentage,
    "cbc:Amount": { "#": ac.amount, "@currencyID": currency },
    "cbc:BaseAmount": ac.baseAmount !== undefined ? { "#": ac.baseAmount, "@currencyID": currency } : undefined,
  };
}

function taxTotalBlock(doc: CanonicalInvoice) {
  return {
    "cbc:TaxAmount": { "#": doc.totals.taxAmount, "@currencyID": doc.document.currency },
    "cac:TaxSubtotal": (doc.taxes ?? []).map((t) => ({
      "cbc:TaxableAmount": { "#": t.taxableAmount, "@currencyID": doc.document.currency },
      "cbc:TaxAmount": { "#": t.taxAmount, "@currencyID": doc.document.currency },
      "cac:TaxCategory": {
        "cbc:ID": t.category,
        "cbc:Percent": t.rate,
        "cbc:TaxExemptionReasonCode": t.exemptionReasonCode,
        "cbc:TaxExemptionReason": t.exemptionReason,
        "cac:TaxScheme": { "cbc:ID": "VAT" },
      },
    })),
  };
}

function legalMonetaryTotalBlock(doc: CanonicalInvoice) {
  const t = doc.totals;
  const cur = doc.document.currency;
  return {
    "cbc:LineExtensionAmount": { "#": t.lineExtensionAmount, "@currencyID": cur },
    "cbc:TaxExclusiveAmount": { "#": t.taxExclusiveAmount, "@currencyID": cur },
    "cbc:TaxInclusiveAmount": { "#": t.taxInclusiveAmount, "@currencyID": cur },
    "cbc:AllowanceTotalAmount": { "#": t.allowanceTotalAmount, "@currencyID": cur },
    "cbc:ChargeTotalAmount": { "#": t.chargeTotalAmount, "@currencyID": cur },
    "cbc:PrepaidAmount": { "#": t.paidAmount, "@currencyID": cur },
    "cbc:PayableRoundingAmount": { "#": t.roundingAmount, "@currencyID": cur },
    "cbc:PayableAmount": { "#": t.payableAmount, "@currencyID": cur },
  };
}

/**
 * Generates the PINT-AE UBL XML string for a fully-normalized, fully-calculated
 * canonical document (post-pipeline). Throws if `document.type` is unset.
 */
export function generatePintAeXml(doc: CanonicalInvoice, opts: { outOfScope?: boolean } = {}): string {
  const isCreditNote = doc.document.type === "CREDIT_NOTE";
  const rootTag = isCreditNote ? "CreditNote" : "Invoice";
  const rootNs = isCreditNote ? NS.rootCreditNote : NS.root;
  const typeCode = resolveDocumentTypeCodeFor(doc, opts.outOfScope);

  const specialBuyerEndpoint = resolveSpecialBuyerEndpoint(doc);
  const buyerEndpoint = specialBuyerEndpoint ?? doc.buyer.endpoint;

  const linesTag = isCreditNote ? "cac:CreditNoteLine" : "cac:InvoiceLine";
  const typeCodeTag = isCreditNote ? "cbc:CreditNoteTypeCode" : "cbc:InvoiceTypeCode";

  const body: Record<string, unknown> = {
    [rootTag]: {
      "@xmlns": rootNs,
      "@xmlns:cac": NS.cac,
      "@xmlns:cbc": NS.cbc,
      "cbc:CustomizationID": doc.profile.specificationIdentifier,
      "cbc:ProfileID": doc.profile.businessProcess,
      // BTAE-02 (ibr-154-ae): the 8-bit UAE transaction-type code is carried
      // in ProfileExecutionID — confirmed against the vendored official
      // example XML, which has no other element for this business term.
      "cbc:ProfileExecutionID": doc.transaction.code,
      "cbc:ID": doc.document.id,
      "cbc:UUID": doc.document.uuid,
      "cbc:IssueDate": doc.document.issueDate,
      "cbc:IssueTime": doc.document.issueTime,
      "cbc:DueDate": doc.document.dueDate,
      [typeCodeTag]: typeCode,
      "cbc:Note": doc.document.note,
      "cbc:TaxPointDate": doc.document.taxPointDate,
      "cbc:DocumentCurrencyCode": doc.document.currency,
      "cbc:TaxCurrencyCode": doc.document.taxCurrency,
      "cbc:AccountingCost": doc.document.accountingCost,
      "cbc:BuyerReference": doc.document.buyerReference,
      "cac:InvoicePeriod": doc.billingPeriod
        ? {
            "cbc:StartDate": doc.billingPeriod.startDate,
            "cbc:EndDate": doc.billingPeriod.endDate,
            "cbc:DescriptionCode": doc.billingPeriod.frequencyCode,
          }
        : undefined,
      "cac:OrderReference": doc.references?.purchaseOrder ? { "cbc:ID": doc.references.purchaseOrder } : undefined,
      "cac:BillingReference": doc.references?.precedingInvoice
        ? {
            "cac:InvoiceDocumentReference": {
              "cbc:ID": doc.references.precedingInvoice.id,
              "cbc:IssueDate": doc.references.precedingInvoice.issueDate,
            },
          }
        : undefined,
      "cac:DespatchDocumentReference": doc.references?.despatchAdvice
        ? { "cbc:ID": doc.references.despatchAdvice }
        : undefined,
      "cac:ContractDocumentReference": doc.references?.contract ? { "cbc:ID": doc.references.contract } : undefined,
      "cac:AccountingSupplierParty": {
        "cac:Party": {
          "cbc:EndpointID": endpointBlock(doc.seller.endpoint.scheme, doc.seller.endpoint.value),
          ...partyBlock(doc.seller),
        },
      },
      "cac:AccountingCustomerParty": {
        "cac:Party": {
          "cbc:EndpointID": endpointBlock(buyerEndpoint.scheme, buyerEndpoint.value),
          ...partyBlock(doc.buyer),
        },
      },
      "cac:PayeeParty": doc.payee
        ? {
            "cac:PartyIdentification": doc.payee.identifier
              ? { "cbc:ID": { "#": doc.payee.identifier, "@schemeID": doc.payee.identifierScheme } }
              : undefined,
            "cac:PartyName": doc.payee.name ? { "cbc:Name": doc.payee.name } : undefined,
          }
        : undefined,
      "cac:Delivery": doc.delivery
        ? {
            "cbc:ActualDeliveryDate": doc.delivery.actualDeliveryDate,
            "cac:DeliveryLocation": doc.delivery.address
              ? {
                  "cac:Address": {
                    "cbc:StreetName": doc.delivery.address.line1,
                    "cbc:CityName": doc.delivery.address.city,
                    "cbc:CountrySubentity": doc.delivery.address.subdivision,
                    "cac:Country": { "cbc:IdentificationCode": doc.delivery.address.countryCode },
                  },
                }
              : undefined,
            "cac:DeliveryParty": doc.delivery.partyName ? { "cac:PartyName": { "cbc:Name": doc.delivery.partyName } } : undefined,
          }
        : undefined,
      "cac:PaymentMeans": doc.payment
        ? {
            "cbc:PaymentMeansCode": doc.payment.meansCode,
            "cbc:PaymentID": doc.payment.paymentId,
            "cac:PayeeFinancialAccount": doc.payment.accountIdentifier
              ? {
                  "cbc:ID": doc.payment.accountIdentifier,
                  "cbc:Name": doc.payment.accountName,
                  "cac:FinancialInstitutionBranch": doc.payment.bankIdentifier
                    ? { "cbc:ID": doc.payment.bankIdentifier }
                    : undefined,
                }
              : undefined,
          }
        : undefined,
      "cac:PaymentTerms": doc.payment?.terms ? { "cbc:Note": doc.payment.terms } : undefined,
      "cac:AllowanceCharge": [
        ...(doc.allowances ?? []).map((a) => allowanceChargeBlock(a, false, doc.document.currency)),
        ...(doc.charges ?? []).map((c) => allowanceChargeBlock(c, true, doc.document.currency)),
      ],
      "cac:TaxTotal": taxTotalBlock(doc),
      "cac:LegalMonetaryTotal": legalMonetaryTotalBlock(doc),
      [linesTag]: (doc.lines ?? []).map((line) => invoiceLineBlock(line, isCreditNote, doc.document.currency)),
    },
  };

  return create({ version: "1.0", encoding: "UTF-8" }, body).end({ prettyPrint: true });
}

function allowanceChargeBlock(
  ac: { reasonCode?: string; reason?: string; percentage?: number; baseAmount?: number; amount: number; taxCategory?: string; taxRate?: number },
  isCharge: boolean,
  currency: string,
) {
  return {
    "cbc:ChargeIndicator": isCharge,
    "cbc:AllowanceChargeReasonCode": ac.reasonCode,
    "cbc:AllowanceChargeReason": ac.reason,
    "cbc:MultiplierFactorNumeric": ac.percentage,
    "cbc:Amount": { "#": ac.amount, "@currencyID": currency },
    "cbc:BaseAmount": ac.baseAmount !== undefined ? { "#": ac.baseAmount, "@currencyID": currency } : undefined,
    "cac:TaxCategory": ac.taxCategory
      ? { "cbc:ID": ac.taxCategory, "cbc:Percent": ac.taxRate, "cac:TaxScheme": { "cbc:ID": "VAT" } }
      : undefined,
  };
}
