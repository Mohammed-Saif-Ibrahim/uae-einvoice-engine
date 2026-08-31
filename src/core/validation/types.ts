export type ValidationSeverity = "error" | "warning";

export interface ValidationIssue {
  /** Stable rule/check identifier, e.g. "ibr-132-ae" or "schema" or a synthetic engine id. */
  ruleId: string;
  /** JSON-pointer-ish path into the canonical document, e.g. "seller.vatNumber". */
  path: string;
  message: string;
  severity: ValidationSeverity;
  /** Which validation layer raised this (see spec §38). */
  layer: "schema" | "codeList" | "businessRules";
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
}

export function mergeResults(...results: ValidationResult[]): ValidationResult {
  const issues = results.flatMap((r) => r.issues);
  return {
    valid: issues.every((i) => i.severity !== "error"),
    issues,
  };
}

export function issue(
  layer: ValidationIssue["layer"],
  ruleId: string,
  path: string,
  message: string,
  severity: ValidationSeverity = "error",
): ValidationIssue {
  return { layer, ruleId, path, message, severity };
}
