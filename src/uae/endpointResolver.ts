import type { CanonicalInvoice, Endpoint } from "../core/models/canonicalInvoice.js";
import { SPECIAL_ENDPOINTS, UAE_ENDPOINT_SCHEME } from "./codeLists/registry.js";

/**
 * Resolves the special buyer endpoint identifiers the engine must generate
 * from transaction context (spec §13), rather than accepting them as free
 * text from the ERP. Returns `undefined` when no special-case endpoint
 * applies, in which case the buyer's own endpoint should be used unmodified.
 */
export function resolveSpecialBuyerEndpoint(doc: CanonicalInvoice): Endpoint | undefined {
  const t = doc.transaction;

  if (t.deemedSupply) {
    return { scheme: UAE_ENDPOINT_SCHEME, value: SPECIAL_ENDPOINTS.DEEMED_SUPPLY };
  }
  if (t.exports && !doc.buyer.endpoint?.value) {
    return { scheme: UAE_ENDPOINT_SCHEME, value: SPECIAL_ENDPOINTS.EXPORT_NOT_PEPPOL_REGISTERED };
  }
  if (!doc.buyer.vatNumber && !doc.buyer.taxIdentificationNumber && !doc.buyer.endpoint?.value) {
    return { scheme: UAE_ENDPOINT_SCHEME, value: SPECIAL_ENDPOINTS.BUYER_NOT_SUBJECT_TO_UAE_EINVOICING };
  }
  return undefined;
}
