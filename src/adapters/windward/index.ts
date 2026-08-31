import type { CanonicalInvoice } from "../../core/models/canonicalInvoice.js";
import type { ErpAdapter } from "../common/erpAdapter.js";
import { WindwardClient, type WindwardClientConfig } from "./client.js";
import { toCanonical } from "./invoiceMapper.js";
import type { WindwardRawInvoice, WindwardTenantConfig } from "./types.js";

export type { WindwardRawInvoice, WindwardTenantConfig } from "./types.js";
export { WindwardClient } from "./client.js";

/**
 * The Windward ERP adapter. This is the only file that should be imported by
 * application code wiring up a Windward-backed tenant — everything else in
 * this folder is an implementation detail.
 */
export class WindwardAdapter implements ErpAdapter<WindwardRawInvoice> {
  readonly name = "windward";
  private readonly client: WindwardClient;

  constructor(
    clientConfig: WindwardClientConfig,
    private readonly tenant: WindwardTenantConfig,
  ) {
    this.client = new WindwardClient(clientConfig);
  }

  async getInvoice(externalId: string): Promise<WindwardRawInvoice> {
    return this.client.fetchInvoiceById(externalId);
  }

  async listChangedInvoices(since: Date): Promise<WindwardRawInvoice[]> {
    return this.client.fetchChangedInvoices(since);
  }

  toCanonical(raw: WindwardRawInvoice): CanonicalInvoice {
    return toCanonical(raw, this.tenant);
  }
}
