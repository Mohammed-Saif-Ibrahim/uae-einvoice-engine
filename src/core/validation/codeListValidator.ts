/**
 * Layer 2 — Code-list validation (spec §38).
 * "Is S a valid VAT category? Is AE valid? Is 0235 valid? Is AED valid?"
 *
 * Runs after schema validation. Checks enumerated codes against the registry
 * in `uae/codeLists/registry.ts` rather than relying on ad-hoc string checks
 * scattered through the business rules.
 */
import type { CanonicalInvoice } from "../models/canonicalInvoice.js";
import {
  isValidAeSubdivision,
  isValidCreditReasonCode,
  isValidExemptionReasonCode,
  isValidFrequencyCode,
  isValidMimeType,
  isValidRegistrationType,
  isValidTaxCategoryCode,
} from "../../uae/codeLists/registry.js";
import { issue, type ValidationResult } from "./types.js";

function checkAddress(
  path: string,
  address: { countryCode: string; subdivision?: string } | undefined,
  issues: ValidationResult["issues"],
) {
  if (!address) return;
  if (address.countryCode === "AE") {
    if (!address.subdivision) {
      issues.push(
        issue("codeList", "ae-address-subdivision-required", `${path}.subdivision`,
          "AE addresses require a subdivision (emirate) code"),
      );
    } else if (!isValidAeSubdivision(address.subdivision)) {
      issues.push(
        issue("codeList", "ae-address-subdivision-invalid", `${path}.subdivision`,
          `'${address.subdivision}' is not a valid AE subdivision (expected one of AUH, DXB, SHJ, UAQ, FUJ, AJM, RAK)`),
      );
    }
  }
}

export function validateCodeLists(doc: CanonicalInvoice): ValidationResult {
  const issues: ValidationResult["issues"] = [];

  checkAddress("seller.address", doc.seller?.address, issues);
  checkAddress("buyer.address", doc.buyer?.address, issues);
  checkAddress("delivery.address", doc.delivery?.address, issues);
  checkAddress("taxRepresentative.address", doc.taxRepresentative?.address, issues);

  if (doc.seller?.legal?.registrationType && !isValidRegistrationType(doc.seller.legal.registrationType)) {
    issues.push(issue("codeList", "registration-type-invalid", "seller.legal.registrationType",
      `'${doc.seller.legal.registrationType}' is not a valid registration type`));
  }
  if (doc.buyer?.legal?.registrationType && !isValidRegistrationType(doc.buyer.legal.registrationType)) {
    issues.push(issue("codeList", "registration-type-invalid", "buyer.legal.registrationType",
      `'${doc.buyer.legal.registrationType}' is not a valid registration type`));
  }

  doc.lines?.forEach((line, i) => {
    if (!isValidTaxCategoryCode(line.tax?.category)) {
      issues.push(issue("codeList", "tax-category-invalid", `lines[${i}].tax.category`,
        `'${line.tax?.category}' is not a valid UAE VAT category code`));
    }
    if (line.tax?.exemptionReasonCode && !isValidExemptionReasonCode(line.tax.exemptionReasonCode)) {
      issues.push(issue("codeList", "exemption-reason-invalid", `lines[${i}].tax.exemptionReasonCode`,
        `'${line.tax.exemptionReasonCode}' is not a recognised exemption reason code`));
    }
    if (line.invoicePeriod?.frequencyCode && !isValidFrequencyCode(line.invoicePeriod.frequencyCode)) {
      issues.push(issue("codeList", "frequency-code-invalid", `lines[${i}].invoicePeriod.frequencyCode`,
        `'${line.invoicePeriod.frequencyCode}' is not a valid frequency code`));
    }
  });

  doc.allowances?.forEach((a, i) => {
    if (!isValidTaxCategoryCode(a.taxCategory)) {
      issues.push(issue("codeList", "tax-category-invalid", `allowances[${i}].taxCategory`,
        `'${a.taxCategory}' is not a valid UAE VAT category code`));
    }
  });
  doc.charges?.forEach((c, i) => {
    if (!isValidTaxCategoryCode(c.taxCategory)) {
      issues.push(issue("codeList", "tax-category-invalid", `charges[${i}].taxCategory`,
        `'${c.taxCategory}' is not a valid UAE VAT category code`));
    }
  });

  if (doc.creditNote?.reasonCode && !isValidCreditReasonCode(doc.creditNote.reasonCode)) {
    issues.push(issue("codeList", "credit-reason-invalid", "creditNote.reasonCode",
      `'${doc.creditNote.reasonCode}' is not a valid credit note reason code`));
  }

  if (doc.billingPeriod?.frequencyCode && !isValidFrequencyCode(doc.billingPeriod.frequencyCode)) {
    issues.push(issue("codeList", "frequency-code-invalid", "billingPeriod.frequencyCode",
      `'${doc.billingPeriod.frequencyCode}' is not a valid frequency code`));
  }

  doc.attachments?.forEach((att, i) => {
    if (att.mimeType && !isValidMimeType(att.mimeType)) {
      issues.push(issue("codeList", "mime-type-invalid", `attachments[${i}].mimeType`,
        `'${att.mimeType}' is not an accepted attachment MIME type`, "warning"));
    }
  });

  return { valid: issues.every((i) => i.severity !== "error"), issues };
}
