// Core model & schema
export * from "./core/models/canonicalInvoice.js";
export { canonicalInvoiceSchema } from "./core/models/schema.js";

// Validation
export { validateCodeLists } from "./core/validation/codeListValidator.js";
export { validateBusinessRules, deriveTransactionCode } from "./core/validation/businessRules.js";
export type { ValidationIssue, ValidationResult, ValidationSeverity } from "./core/validation/types.js";

// Calculation
export {
  calculateLineNetAmount,
  calculateVatAmount,
  calculateLines,
  calculateVatBreakdown,
  calculateTotals,
  calculateLineAedFields,
  resolveAedRate,
} from "./core/calculation/calculator.js";

// UAE-specific
export * from "./uae/codeLists/registry.js";
export { resolveProfile, resolveDocumentTypeCodeFor } from "./uae/profile.js";
export { resolveSpecialBuyerEndpoint } from "./uae/endpointResolver.js";
export { generatePintAeXml } from "./uae/xml/generator.js";

// Pipeline
export { processInvoice } from "./pipeline/processInvoice.js";
export type { ProcessInvoiceOptions, ProcessInvoiceResult } from "./pipeline/processInvoice.js";

// Adapters
export type { ErpAdapter } from "./adapters/common/erpAdapter.js";
export { WindwardAdapter } from "./adapters/windward/index.js";
export type { WindwardRawInvoice, WindwardTenantConfig } from "./adapters/windward/index.js";
