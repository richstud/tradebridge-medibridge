# Testing log

How we test, what failed, and what we changed. Results files: `EVAL_RESULTS.md` (tool accuracy, no AI cost) and `LIVE_EVAL_RESULTS.md` (end-to-end agent runs on the deployed site).

## Test layers

1. **Unit tests** (`npm test`): 22 tests on the calculation logic, including the MediBridge care planner (ranking, itemised totals, self-arranged options, home-country trips, transplant compliance, cover plans, currency).
2. **Evaluation set** (`node tests/run-eval.mjs`): 56 labelled cases with an expected answer each, covering HS classification, full HS-list search, CEPA duty lookup, the Origin Optimizer, buyer screening, DepositBack deadlines and claims, the MediBridge bill audit and cost estimate.
3. **Live agent runs** (`node tests/live-eval.mjs`): full tasks through the real model, checking that the agent uses the right tools, asks when unsure, requests approval before outward actions, and discloses simulated data.
4. **Browser walkthrough**: the patient planner (/plan/) is tested end to end — hospital ranking, options, currency switch, transplant legal check, enquiry and call-back. Both agents also run both agents run end to end in a headless browser (questions, approvals, PDFs, audit log) with a scripted model.

## Failures found and fixed

| Date | Case | What went wrong | Fix | After |
|---|---|---|---|---|
| 2026-12-27 | Tied HS matches (e.g. "brass items") | When two codes matched equally, the lower-confidence one was listed first. | Apply the ambiguity penalty to all tied matches and re-sort. | Both shown at equal, low confidence; agent asks the user. |
| 2026-12-28 | C10 "embroidered cushion covers" | Suggested kurtas (6211.42) because "embroidered" and "cotton" counted like product names. | Weighted matching: descriptive words count 0.35, product names 1.0; descriptive-only matches always need confirmation. | Low confidence (45%), agent asks. |
| 2026-12-28 | C11 "Haldi" | Correct code but marked low confidence, so the agent would ask needlessly. | Same weighting: one product name gives 80%. | 80%, no question needed. |
| 2026-12-28 | C15 "chikan work sarees" | After the first fix, "chikan" (a craft name) made sarees look like kurtas with 80% confidence. | Craft and place names (chikan, Moradabad, Kanpur, Agra, Jaipuri) treated as descriptive words. | 45%, agent asks. |
| 2026-12-28 | Live run, DepositBack | The agent itself pointed out that an expired shipment counted the full AED 5,400 deposit as "at risk" while the likely loss was about AED 1,440. | Tool now reports worst case and likely loss separately; dashboard label says "worst case". | Consistent numbers. |
| 2026-12-28 | Live run, result display | Tables in the agent's final answer showed as raw text. | Added table rendering. | Tables render. |
| 2026-12-28 | User test: "chilli" | Product not in the 8-line dataset, so the agent asked the owner to type an HS code they did not know. | Added the full HS list (5,613 codes) with search_hs_codes and lookup_hs_code, Indian trade-name synonyms, and a rule that the agent finds the code itself and only asks the owner to confirm. | Chilli powder → 0904.22 found automatically. |
| 2026-12-28 | S01 "chilli powder" (first version) | Search ranked "mica powder" first: the word "powder" outweighed the product. | Form words (powder, dried, sticks, red…) only break ties; product words decide. | 0904.22 ranked first. |
| 2026-12-28 | User test: typing an answer | Keys typed into the agent's answer box (and the access-code box) did not appear. The Enter-key handler returned false for every other key, which cancels the keystroke. | Rewrote both handlers; browser test now types answers key by key instead of filling them. | Typing works. |
| 2026-12-28 | C05 "basmati rice 1121" | Test expectation was wrong (expected a question; the match is clear). | Corrected the expected answer. | Pass. |

## Known limits (disclosed)

- Detailed tariff data covers 8 product lines; any other valid HS code gets the general CEPA rule, clearly marked **estimated — verify**.
- DepositBack uses **simulated** bills of entry; customs rules are configurable and marked verify.
- MediBridge uses **synthetic** patients, bills and add-on frequencies, and **fictional** hospitals, insurers and an aid foundation with illustrative prices. Flights and visa fees are estimates; exchange rates are live.
- Kidney transplant is quoted only for a living related donor with the legal approvals of the treatment country; MediBridge never arranges or pays donors.
- The prototype drafts emails, letters and claims; it never sends or submits them.
