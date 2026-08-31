/**
 * Pipeline orchestrator (spec §43).
 *
 * Steps implemented here (numbers refer to the spec's 17-step pipeline):
 *  2. Normalize input (defaults, profile)
 *  3. Resolve profile
 *  4. Resolve transaction type
 *  6-7. Validate parties / lines (schema + code list + business rules)
 *  8-11. Calculate line amounts, allowances/charges, VAT breakdown, totals
 *  12. Validate business rules (post-calculation, e.g. computed totals)
 *  13. Generate UBL
 *
 * Steps 14-17 (XSD validation, Schematron validation, final XML, ASP submission)
 * are explicitly out of scope for this repo — see README.md.
 */
import type { CanonicalInvoice } from "../core/models/canonicalInvoice.js";
import { canonicalInvoiceSchema } from "../core/models/schema.js";
import { validateCodeLists } from "../core/validation/codeListValidator.js";
import { deriveTransactionCode, validateBusinessRules } from "../core/validation/businessRules.js";
import { mergeResults, issue, type ValidationResult } from "../core/validation/types.js";
import {
  calculateLineAedFields,
  calculateLines,
  calculateTotals,
  calculateVatBreakdown,
  resolveAedRate,
} from "../core/calculation/calculator.js";
import { resolveProfile, resolveDocumentTypeCodeFor } from "../uae/profile.js";
import { generatePintAeXml } from "../uae/xml/generator.js";

export interface ProcessInvoiceOptions {
  /** Treat the document as the "out-of-scope" profile variant (480/81) instead of self-billing (389/261). */
  outOfScope?: boolean;
  /** Skip XML generation even if validation passes (useful for a pure validate-only call). */
  skipXmlGeneration?: boolean;
}

export interface ProcessInvoiceResult {
  valid: boolean;
  validation: ValidationResult;
  /** The normalized + calculated canonical document (always returned, even if invalid, for debugging). */
  document: CanonicalInvoice;
  /** PINT-AE UBL XML, present only when `valid` is true and generation was not skipped. */
  xml?: string;
}

/**
 * Runs the full validate + calculate (+ generate) pipeline against a
 * caller/adapter-supplied canonical document. The input's engine-derived
 * fields (uuid aside — see below) are ignored and recomputed.
 */
export function processInvoice(input: CanonicalInvoice, options: ProcessInvoiceOptions = {}): ProcessInvoiceResult {
  // --- Step 2/3: normalize + resolve profile -------------------------------------------------
  const normalized: CanonicalInvoice = {
    ...input,
    profile: resolveProfile(),
    transaction: { ...input.transaction },
  };

  // --- Step 4: resolve transaction type code --------------------------------------------------
  normalized.transaction.code = deriveTransactionCode(normalized.transaction);
  normalized.document = {
    ...normalized.document,
    typeCode: resolveDocumentTypeCodeFor(normalized, options.outOfScope),
  };

  // --- Step 8-9: calculate line amounts + allowances/charges baked into net amount ------------
  // AED-denominated fields (BTAE-08, BTAE-10, IBT-111) are required whenever line VAT information
  // is present — i.e. essentially always — not only when the document currency is foreign. See
  // `resolveAedRate` for why AED-native documents get an identity rate rather than being skipped.
  const exchangeRate = resolveAedRate(normalized.document.currency, normalized.currencyExchangeRate);
  let lines = calculateLines(normalized.lines);
  lines = calculateLineAedFields(lines, exchangeRate);
  normalized.lines = lines;

  // --- Step 10: VAT breakdown -------------------------------------------------------------------
  normalized.taxes = calculateVatBreakdown(lines, normalized.allowances, normalized.charges);

  // --- Step 11: totals -----------------------------------------------------------------------
  normalized.totals = calculateTotals(
    lines,
    normalized.allowances,
    normalized.charges,
    normalized.taxes,
    input.totals,
    exchangeRate,
  );

  // --- Step 1/6/7/12: validation layers --------------------------------------------------------
  const schemaResult = validateSchema(normalized);
  // Code-list + business-rule validation still run even on schema failure, best-effort,
  // so a caller gets the fullest possible error report in one pass.
  const codeListResult = validateCodeLists(normalized);
  const businessRulesResult = validateBusinessRules(normalized);
  const validation = mergeResults(schemaResult, codeListResult, businessRulesResult);

  if (!validation.valid || options.skipXmlGeneration) {
    return { valid: validation.valid, validation, document: normalized };
  }

  // --- Step 13: generate UBL XML ----------------------------------------------------------------
  const xml = generatePintAeXml(normalized, { outOfScope: options.outOfScope });
  return { valid: true, validation, document: normalized, xml };
}

function validateSchema(doc: CanonicalInvoice): ValidationResult {
  const result = canonicalInvoiceSchema.safeParse(doc);
  if (result.success) {
    return { valid: true, issues: [] };
  }
  const issues = result.error.issues.map((zi) =>
    issue("schema", "schema", zi.path.join("."), zi.message),
  );
  return { valid: false, issues };
}
