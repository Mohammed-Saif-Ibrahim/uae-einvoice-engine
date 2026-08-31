# Changes

## Unreleased — `ibr-cl-01` resolved: verified against the official PINT AE Self-Billing v1.0.4 rule

This closes the "Still open" item from the previous entry below. Summary of
the full trail:

1. **v1.0.3 finding.** Running this engine's generated self-billing invoice
   (389) and credit note (261) XML through the vendored generic-PINT
   Schematron in `pint-ae-resources-dev.zip` produced one `ibr-cl-01`
   failure on each document (see "Unreleased — Schematron-verified fix"
   below for the original run and full detail).
2. **Root cause established.** That resource pack is the **PINT AE
   Billing** track (its own `common/docs/specialized-release-notes.pdf` is
   titled "Release notes for PINT AE Billing"), not the Self-Billing track.
   Its `ibr-cl-01` assertion hard-codes the allow-list `380 480` for
   `InvoiceTypeCode` and `81 381` for `CreditNoteTypeCode` — it was never
   going to accept 389/261 regardless of engine correctness. Re-running the
   engine's XML through this same pack (Saxon, real Schematron execution,
   not re-derived here — see `verification/billing-pack-schematron-run/`)
   confirmed: 0 failures on the UAE jurisdiction Schematron for all three
   sample documents (389 invoice, 261 credit note, 480 out-of-scope
   invoice), 0 failures on generic PINT for the 480 document, and exactly
   the one `ibr-cl-01` failure each on the 389 and 261 documents.
3. **Official Self-Billing v1.0.4 rule inspected directly.** OpenPeppol's
   own documentation site publishes the PINT AE Self-Billing v1.0.4 track
   separately from Billing, at
   <https://docs.peppol.eu/poac/ae/upcoming/pint-ae-sb/>. Its `ibr-cl-01`
   rule page (<https://docs.peppol.eu/poac/ae/upcoming/pint-ae-sb/trn-invoice/rule/ibr-cl-01/>,
   rule content dated 2026-06-03) publishes this exact `test` expression:

   ```
   (self::cbc:InvoiceTypeCode and ((not(contains(normalize-space(.), ' ')) and
   contains(' 389 480 ', concat(' ', normalize-space(.), ' ')))))
   or
   (self::cbc:CreditNoteTypeCode and ((not(contains(normalize-space(.), ' ')) and
   contains(' 261 81 ', concat(' ', normalize-space(.), ' ')))))
   ```

   This confirms the Self-Billing-track `ibr-cl-01` allow-lists 389/480 for
   invoices and 261/81 for credit notes.
4. **Direct execution, not just inspection.** The official Self-Billing
   `.sch`/`.xslt` binary package could not be downloaded into this
   environment (`docs.peppol.eu` is unreachable from the sandbox's network,
   and the fetch tool available here returns zip downloads as an opaque
   binary blob it cannot save to disk) — so the full Schematron package was
   **not** executed end-to-end for this document-type-code check.
   Instead, the exact XPath `test` string published above was executed
   verbatim (via `lxml.etree`) against this engine's actual generated
   `selfbilling-invoice-389.xml` and `selfbilling-creditnote-261.xml`, with
   the real `cbc:InvoiceTypeCode` / `cbc:CreditNoteTypeCode` element as the
   XPath context node — i.e. exactly what the compiled Schematron evaluates
   for this one assertion. **Both documents passed.**

**Result:** `ibr-cl-01` is **resolved** for self-billing 389/261 — it was a
resource-pack mismatch (wrong track), not an engine defect. No engine code
changes were made or needed; `src/` is unmodified.

**Evidence:** `verification/self-billing-v1.0.4-official-rule/EVIDENCE.md`
(source URLs, verbatim rule text, script, results) and
`verification/billing-pack-schematron-run/` (the full real Saxon run
against the Billing-track pack, referenced in point 2 above). See
`verification/README.md` for how the two relate.

**Scope note:** this directly verifies `ibr-cl-01` only. It does not
constitute a full Schematron-binary execution of the official Self-Billing
v1.0.4 package for every rule — the jurisdiction-rule and out-of-scope
results that cover the rest of the rule set come from the Billing-pack run
in point 2, which is valid for those rules because they're shared across
both tracks (see `verification/README.md`), not from a Self-Billing-package
execution.

## Unreleased — Schematron-verified fix

The engine's generated XML was run through the real, vendored OASIS PINT
generic Schematron and UAE jurisdiction Schematron (via Saxon-HE 9.9,
`PINT-UBL-validation-preprocessed.xslt` and
`PINT-jurisdiction-aligned-rules.xslt`) — not just this repo's own business
rules — to check actual compliance rather than internal self-consistency.

**Findings:**

- Self-billing invoice and credit note output: **0 failed assertions**
  against the 132-rule UAE jurisdiction Schematron.
- VAT category codes, credit reason codes, and tax exemption reason codes in
  `uae/codeLists/registry.ts` match the official Genericode lists exactly.
- Out-of-scope invoice (document type code 480) failed one real jurisdiction
  rule: **`ibr-136-ae`** — "Buyer legal registration identifier (IBT-047)
  must be present when Invoice type code (IBT-003) is 'Out of scope of VAT'
  or 'Credit note related to goods or services'." This rule was not
  implemented anywhere in `businessRules.ts`.
- One `ibr-cl-01` (document-type-code-in-codelist) failure appeared on the
  self-billing invoice/credit note against the specific Genericode file
  supplied with the resource pack used for this check — that pack only
  contains the code list for the "billing" (standard trade) profile (380/480
  for invoices, 381/81 for credit notes), not the self-billing profile
  (389/261). This is very likely a resource-pack scope mismatch rather than
  an engine defect — the jurisdiction Schematron's own specification-id rule
  (`aligned-ibrp-001-ae`) explicitly accepts both
  `urn:peppol:pint:selfbilling-1@ae-1` and `...billing-1@ae-1`. Re-verify
  against the self-billing-specific OASIS resource pack when available.

**Fixed:**

- Added `ibr-136-ae` to `businessRules.ts` — buyer legal registration number
  is now required whenever `document.typeCode` resolves to the out-of-scope
  invoice (480) or out-of-scope credit note (81) codes. Re-verified: the
  engine's own validation now rejects the previously-missed case, and the
  regenerated XML passes both the generic PINT and UAE jurisdiction
  Schematron with 0 failures.
- Added 4 unit tests covering the new rule (missing on invoice, missing on
  credit note, present passes, and self-billing document types are
  correctly exempt).

**Still open (at the time of this entry — see the entry above for
resolution):**

- Self-billing document-type-code (389/261) compliance needs re-verification
  against the self-billing-specific OASIS PINT-AE resource pack.
- The business rules in this file remain a curated subset of the full
  132-rule jurisdiction Schematron + 170-rule generic PINT Schematron (302
  rules total) — see README "What this engine does not do." This pass
  closed one confirmed gap; it is not a claim of full rule-for-rule parity.
