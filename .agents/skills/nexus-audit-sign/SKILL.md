---
name: nexus-audit-sign
description: Audit non-working features and root causes, then embed the signature watermark asset in Nexus-Enterprise-Intelligence-Platform.
argument-hint: [optional focus area or path]
disable-model-invocation: true
---

# Nexus Audit & Signature Integration

Target project: `Nexus-Enterprise-Intelligence-Platform`
Signature source file: `C:\Users\LENOVO\Desktop\Nexus-Enterprise-Intelligence-Platform\backup_signatures\myphotosign_292447_b.png`
Optional user scope: `$ARGUMENTS`

## Phase 1: Scrape & Analyze Non-Working Functionality

1. Inventory routes, UI components, event handlers, API clients, background jobs, and tests across the project (or within `$ARGUMENTS` if provided).
2. Flag broken or incomplete functionality, including:
   - Unimplemented stubs, `TODO`/`FIXME` placeholders, empty handlers, or mocked responses left in production paths.
   - Broken imports, missing environment variables, mismatched API endpoints/payloads, or unhandled promise rejections.
   - Dead UI controls, unreachable routes, or failing build/lint/type/test checks.
3. For each finding, record:
   - **Feature / Module** and **File Path(s)**
   - **Observed Symptom** (what fails or does not work)
   - **Root Cause Analysis** (why it is failing)
   - **Recommended Fix**
4. Write the findings to `docs/FUNCTIONALITY_AUDIT.md` in the project root.

## Phase 2: Integrate Signature & Anti-Tamper Watermark

1. Copy `C:\Users\LENOVO\Desktop\Nexus-Enterprise-Intelligence-Platform\backup_signatures\myphotosign_292447_b.png` into a dedicated bundled asset directory inside the project (for example, `src/assets/signatures/myphotosign_292447_b.png` or `public/assets/signatures/myphotosign_292447_b.png` depending on the framework).
2. Add a reusable signature/watermark component or utility that renders `myphotosign_292447_b.png` across key views and/or exported visuals/reports, while noting honestly in code comments that client-side protections deter casual copying rather than providing DRM-grade security.
3. Add a build-time or startup check that verifies the signature asset exists and is non-empty so accidental deletion is caught early.
4. Summarize all changes and any remaining risks clearly after running the project's build/check commands.
