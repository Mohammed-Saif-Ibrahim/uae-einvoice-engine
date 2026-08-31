/**
 * Calculation engine (spec §24-28).
 *
 * Nothing here is optional/ERP-supplied — these are the engine-owned derived
 * values ("Our engine calculates": line net amounts, VAT breakdown, taxable
 * amounts, VAT amounts, document totals, AED tax values, rounding — spec §40).
 * The pipeline calls these functions to fill in the `readOnly` fields of the
 * canonical model before the document is treated as final.
 */
import type {
  CanonicalInvoice,
  DocumentAllowanceCharge,
  Line,
  LineAllowanceCharge,
  TaxCategoryCode,
  TaxSubtotal,
  Totals,
} from "../models/canonicalInvoice.js";
import { UAE_STANDARD_VAT_RATE } from "../../uae/codeLists/registry.js";

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function sumAllowanceCharge(items: LineAllowanceCharge[] | DocumentAllowanceCharge[] | undefined): number {
  return (items ?? []).reduce((acc, ac) => acc + ac.amount, 0);
}

/**
 * lineNet = quantity * (netPrice / baseQuantity) + lineCharges - lineAllowances (spec §24).
 */
export function calculateLineNetAmount(line: Line): number {
  const unitNet = line.price.net / line.price.baseQuantity;
  const base = line.quantity * unitNet;
  const charges = sumAllowanceCharge(line.charges);
  const allowances = sumAllowanceCharge(line.allowances);
  return round2(base + charges - allowances);
}

/**
 * VAT amount for a single tax category/rate given a taxable base (spec §17-18, §27).
 * Categories E, O, Z, and Ν all resolve to a zero VAT amount by rule; only S and
 * (at line level) AE are computed as taxableAmount * rate / 100.
 */
export function calculateVatAmount(category: TaxCategoryCode, rate: number | undefined, taxableAmount: number): number {
  switch (category) {
    case "S":
      return round2((taxableAmount * (rate ?? UAE_STANDARD_VAT_RATE)) / 100);
    case "AE":
      // Reverse charge: VAT is accounted for by the buyer; the line/document VAT amount is 0.
      return 0;
    case "E":
    case "O":
    case "Z":
    case "Ν":
      return 0;
  }
}

/**
 * Applies VAT calculation + net amount calculation to every line, returning
 * new line objects with `netAmount`, `tax.amount` populated (spec §25).
 */
export function calculateLines(lines: Line[]): Line[] {
  return lines.map((line) => {
    const netAmount = calculateLineNetAmount(line);
    const vatAmount = calculateVatAmount(line.tax.category, line.tax.rate, netAmount);
    return {
      ...line,
      netAmount,
      tax: {
        ...line.tax,
        amount: vatAmount,
      },
    };
  });
}

/**
 * Groups lines + document-level allowances/charges by (category, normalized rate)
 * into VAT breakdown subtotals (spec §26).
 */
export function calculateVatBreakdown(
  lines: Line[],
  allowances: DocumentAllowanceCharge[] | undefined,
  charges: DocumentAllowanceCharge[] | undefined,
): TaxSubtotal[] {
  type Bucket = { category: TaxCategoryCode; rate?: number; taxableAmount: number };
  const buckets = new Map<string, Bucket>();

  const addToBucket = (category: TaxCategoryCode, rate: number | undefined, amount: number) => {
    const normalizedRate = rate === undefined ? undefined : round2(rate);
    const key = `${category}/${normalizedRate ?? ""}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.taxableAmount = round2(existing.taxableAmount + amount);
    } else {
      buckets.set(key, { category, rate: normalizedRate, taxableAmount: round2(amount) });
    }
  };

  for (const line of lines) {
    const amount = line.netAmount ?? calculateLineNetAmount(line);
    addToBucket(line.tax.category, line.tax.rate, amount);
  }
  for (const a of allowances ?? []) {
    addToBucket(a.taxCategory, a.taxRate, -a.amount);
  }
  for (const c of charges ?? []) {
    addToBucket(c.taxCategory, c.taxRate, c.amount);
  }

  return Array.from(buckets.values()).map((b) => ({
    category: b.category,
    rate: b.rate,
    taxableAmount: b.taxableAmount,
    taxAmount: calculateVatAmount(b.category, b.rate, b.taxableAmount),
  }));
}

/**
 * Document totals per the BIS formulas (spec §28):
 *   LineExtensionAmount   = SUM(line.netAmount)
 *   AllowanceTotalAmount  = SUM(document allowances)
 *   ChargeTotalAmount     = SUM(document charges)
 *   TaxExclusiveAmount    = LineExtensionAmount - AllowanceTotalAmount + ChargeTotalAmount
 *   TaxAmount             = SUM(VAT breakdown tax amounts)
 *   TaxInclusiveAmount    = TaxExclusiveAmount + TaxAmount
 *   PayableAmount         = TaxInclusiveAmount - PaidAmount + RoundingAmount
 */
export function calculateTotals(
  lines: Line[],
  allowances: DocumentAllowanceCharge[] | undefined,
  charges: DocumentAllowanceCharge[] | undefined,
  vatBreakdown: TaxSubtotal[],
  existing: Totals | undefined,
  exchangeRateToAed: number | undefined,
): Totals {
  const lineExtensionAmount = round2(
    lines.reduce((acc, l) => acc + (l.netAmount ?? calculateLineNetAmount(l)), 0),
  );
  const allowanceTotalAmount = round2(sumAllowanceCharge(allowances));
  const chargeTotalAmount = round2(sumAllowanceCharge(charges));
  const taxExclusiveAmount = round2(lineExtensionAmount - allowanceTotalAmount + chargeTotalAmount);
  const taxAmount = round2(vatBreakdown.reduce((acc, t) => acc + (t.taxAmount ?? 0), 0));
  const taxInclusiveAmount = round2(taxExclusiveAmount + taxAmount);
  const paidAmount = existing?.paidAmount ?? 0;
  const roundingAmount = existing?.roundingAmount ?? 0;
  const payableAmount = round2(taxInclusiveAmount - paidAmount + roundingAmount);

  const totals: Totals = {
    lineExtensionAmount,
    allowanceTotalAmount,
    chargeTotalAmount,
    taxExclusiveAmount,
    taxAmount,
    taxInclusiveAmount,
    paidAmount,
    roundingAmount,
    payableAmount,
  };

  if (exchangeRateToAed !== undefined) {
    totals.taxInclusiveAmountAED = round2(taxInclusiveAmount * exchangeRateToAed);
    totals.taxAmountAED = round2(taxAmount * exchangeRateToAed);
  }

  return totals;
}

/**
 * Resolves the effective document-currency-to-AED rate for AED-denominated
 * derived fields (BTAE-08 line VAT AED, BTAE-10 line amount payable AED,
 * IBT-111 document tax amount AED). UAE rules require these fields whenever
 * line VAT information is present — which is essentially always — not only
 * for foreign-currency documents. When the document currency IS AED, the
 * "exchange rate" is trivially 1 (identity); an explicit
 * `currencyExchangeRate.rate` is only needed, and only used, when the
 * document currency differs from AED.
 */
export function resolveAedRate(documentCurrency: string, currencyExchangeRate: { rate: number } | undefined): number | undefined {
  if (documentCurrency === "AED") return 1;
  return currencyExchangeRate?.rate;
}

/** Populates BTAE-08 (line VAT AED) and BTAE-10 (line amount payable AED) when applicable (spec §25). */
export function calculateLineAedFields(lines: Line[], exchangeRateToAed: number | undefined): Line[] {
  if (exchangeRateToAed === undefined) return lines;
  return lines.map((line) => {
    const netAmount = line.netAmount ?? calculateLineNetAmount(line);
    const vatAmount = line.tax.amount ?? 0;
    return {
      ...line,
      tax: { ...line.tax, amountAED: round2(vatAmount * exchangeRateToAed) },
      amountPayableAED: round2((netAmount + vatAmount) * exchangeRateToAed),
    };
  });
}
