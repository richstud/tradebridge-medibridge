# Testing log

How we test, what failed, and what we changed. Results files: `EVAL_RESULTS.md` (tool accuracy, no AI cost) and `LIVE_EVAL_RESULTS.md` (end-to-end agent runs on the deployed site).

## Test layers

1. **Unit tests** (`npm test`): 14 tests on the calculation logic.
2. **Evaluation set** (`node tests/run-eval.mjs`): 46 labelled cases with an expected answer each, covering HS classification, CEPA duty lookup, the Origin Optimizer, buyer screening, DepositBack deadlines and claims, the MediBridge bill audit and cost estimate.
3. **Live agent runs** (`node tests/live-eval.mjs`): full tasks through the real model, checking that the agent uses the right tools, asks when unsure, requests approval before outward actions, and discloses simulated data.
4. **Browser walkthrough**: both agents run end to end in a headless browser (questions, approvals, PDFs, audit log) with a scripted model.

## Failures found and fixed

| Date | Case | What went wrong | Fix | After |
|---|---|---|---|---|
| 2026-12-27 | Tied HS matches (e.g. "brass items") | When two codes matched equally, the lower-confidence one was listed first. | Apply the ambiguity penalty to all tied matches and re-sort. | Both shown at equal, low confidence; agent asks the user. |
| 2026-12-28 | C10 "embroidered cushion covers" | Suggested kurtas (6211.42) because "embroidered" and "cotton" counted like product names. | Weighted matching: descriptive words count 0.35, product names 1.0; descriptive-only matches always need confirmation. | Low confidence (45%), agent asks. |
| 2026-12-28 | C11 "Haldi" | Correct code but marked low confidence, so the agent would ask needlessly. | Same weighting: one product name gives 80%. | 80%, no question needed. |
| 2026-12-28 | C15 "chikan work sarees" | After the first fix, "chikan" (a craft name) made sarees look like kurtas with 80% confidence. | Craft and place names (chikan, Moradabad, Kanpur, Agra, Jaipuri) treated as descriptive words. | 45%, agent asks. |
| 2026-12-28 | Live run, DepositBack | The agent itself pointed out that an expired shipment counted the full AED 5,400 deposit as "at risk" while the likely loss was about AED 1,440. | Tool now reports worst case and likely loss separately; dashboard label says "worst case". | Consistent numbers. |
| 2026-12-28 | Live run, result display | Tables in the agent's final answer showed as raw text. | Added table rendering. | Tables render. |
| 2026-12-28 | C05 "basmati rice 1121" | Test expectation was wrong (expected a question; the match is clear). | Corrected the expected answer. | Pass. |

## Known limits (disclosed)

- Tariff dataset covers 8 product lines; rates and origin rules are marked **verify**.
- DepositBack uses **simulated** bills of entry; customs rules are configurable and marked verify.
- MediBridge uses **synthetic** patients, bills and add-on frequencies.
- The prototype drafts emails, letters and claims; it never sends or submits them.
