import type { CanonicalInvoice, Profile } from "../core/models/canonicalInvoice.js";
import { resolveDocumentTypeCode } from "./codeLists/registry.js";

/**
 * Builds the fixed self-billing profile block (spec §5). The engine derives
 * these constants rather than accepting arbitrary values from the caller —
 * this project only implements the PINT AE Self-Billing 1.0.4 profile.
 */
export function resolveProfile(executionIdentifier?: string): Profile {
  return {
    jurisdiction: "AE",
    type: "SELF_BILLING",
    version: "1.0.4",
    specificationIdentifier: "urn:peppol:pint:selfbilling-1@ae-1",
    businessProcess: "urn:peppol:bis:selfbilling",
    ...(executionIdentifier ? { executionIdentifier } : {}),
  };
}

/**
 * Resolves the UBL type code (389/261/480/81) for a document (spec §4/§31).
 * `outOfScope` covers the "Out-of-scope invoice/credit note" document types
 * that share this package but are not self-billing.
 */
export function resolveDocumentTypeCodeFor(doc: CanonicalInvoice, outOfScope = false): string {
  return resolveDocumentTypeCode(outOfScope ? "OUT_OF_SCOPE" : "SELF_BILLING", doc.document.type);
}
