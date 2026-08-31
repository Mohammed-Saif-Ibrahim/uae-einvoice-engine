/**
 * Windward API client.
 *
 * This is a minimal, intentionally mockable HTTP client shape — the ZIP's
 * design notes reference "your Windward client" but no live credentials or
 * real endpoint contract were supplied with this project, so this file
 * models the shape of a real client (constructor config + one fetch method)
 * without inventing undocumented endpoint paths or payloads. Replace
 * `fetchInvoiceById` / `fetchChangedInvoices` with real calls against
 * Windward's actual WebAPI once endpoint documentation is available.
 */
import type { WindwardRawInvoice } from "./types.js";

export interface WindwardClientConfig {
  baseUrl: string;
  apiKey: string;
  /** Injectable fetch implementation, mainly for testing. */
  fetchImpl?: typeof fetch;
}

export class WindwardClient {
  constructor(private readonly config: WindwardClientConfig) {}

  async fetchInvoiceById(invoiceId: string): Promise<WindwardRawInvoice> {
    const fetchImpl = this.config.fetchImpl ?? fetch;
    const res = await fetchImpl(`${this.config.baseUrl}/invoices/${encodeURIComponent(invoiceId)}`, {
      headers: { Authorization: `Bearer ${this.config.apiKey}` },
    });
    if (!res.ok) {
      throw new Error(`Windward API error fetching invoice ${invoiceId}: ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as WindwardRawInvoice;
  }

  async fetchChangedInvoices(since: Date): Promise<WindwardRawInvoice[]> {
    const fetchImpl = this.config.fetchImpl ?? fetch;
    const res = await fetchImpl(
      `${this.config.baseUrl}/invoices?changedSince=${encodeURIComponent(since.toISOString())}`,
      { headers: { Authorization: `Bearer ${this.config.apiKey}` } },
    );
    if (!res.ok) {
      throw new Error(`Windward API error listing changed invoices: ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as WindwardRawInvoice[];
  }
}
