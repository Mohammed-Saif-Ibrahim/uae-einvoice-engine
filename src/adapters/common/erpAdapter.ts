/**
 * Standard ERP/POS adapter interface.
 *
 * "ERP/POS-specific logic should never leak into the UAE e-invoicing core."
 * Each adapter's only job is: fetch data from the source system and convert
 * it into the canonical invoice model. An adapter must NOT know anything
 * about PINT-AE, UBL, VAT category codes, or UAE business rules — that
 * knowledge lives entirely in `core/` and `uae/`.
 */
import type { CanonicalInvoice } from "../../core/models/canonicalInvoice.js";

export interface ErpAdapter<TRawInvoice = unknown> {
  /** Human-readable adapter name, used in logs/telemetry (e.g. "windward"). */
  readonly name: string;

  /** Fetches a single invoice from the source ERP/POS system by its native id. */
  getInvoice(externalId: string): Promise<TRawInvoice>;

  /** Converts one ERP-native invoice payload into the canonical model. */
  toCanonical(raw: TRawInvoice): CanonicalInvoice;

  /**
   * Optionally lists invoices changed since a given point, for the sync
   * engine (spec §6 "Synchronization engine"). Adapters that only support
   * single-record lookups may omit this.
   */
  listChangedInvoices?(since: Date): Promise<TRawInvoice[]>;
}
