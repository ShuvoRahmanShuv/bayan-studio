# Bayan Studio — Translation Completeness Report (V8.4)

## 1. Root Causes Identified in Pre-V8.4 Code
Line-level code audit identified four interacting defects that caused missing or silently untranslated captions:
1. **75% coverage acceptance (`worker/src/providers/types.ts:558`):** `validateTranslatedOutput()` accepted chunks where up to 25% of cues were dropped by an LLM, marking them valid without recovery.
2. **Silent source-text fallback (`worker/src/index.ts:1750` & `:2077`):** Both `/v1/transcribe-chunk` and `/v1/translate-segments` executed `routedMt.result.translations.get(idx) || seg.text`, silently filling missing translations with untranslated source text and returning `status: "completed"`.
3. **Unbatched frontend re-translation truncation (`frontend/src/engine/browserBackend.ts:984` & `worker/src/index.ts:2001`):** Sending all segments in a single request caused the Worker's `.slice(0, 120)` cap to silently drop every segment past #120 on longer videos, and line 990 substituted `seg.original_text`.
4. **Lost ASR work on translation error (`worker/src/index.ts:1677`):** Any translation failure discarded the already-completed ASR transcript instead of returning it for targeted retry.

## 2. V8.4 Enforcement Architecture
- **Per-Segment Validator (`validateSegmentTranslationCompleteness`):** Checks **every** source segment ID individually for missing entries, empty strings, target-script mismatch (e.g., English leak or Devanagari contamination on Bangla `bn-BD` target), and verbatim non-Latin source copies.
- **Bounded Batching + Targeted Missing-Only Recovery (`routeCompleteTextTranslation`):**
  - Splits translation calls into `<= 20`-cue batches (`<= 24` on client `/v1/translate-segments`) so output JSON never truncates.
  - Runs up to 2 targeted recovery passes **only** on `missingIds` and `invalidIds` (`<= 8` cues per sub-batch), escalating across authorized compatible fallback providers on pass 2 while strictly locking the user's requested target language.
- **Zero Silent Source Substitution:** Missing translations remain empty (`""`) and force `status: "partial_translation"` with explicit `translation_coverage: { total, translated, missing_ids, complete: false }`.
- **1-Click Recovery Without Repeating ASR:** Studio preserves all completed ASR cues, timestamps, word timings, manual edits, and valid translations, surfacing a **Retry Missing Translations (N)** button (`browserRetryMissingTranslations`) that retries only untranslated segment IDs.

## 3. Automated Verification Results
- Pure-logic unit suite (`v84_unit_security_checks.mts`): **5/5 assertions passed** (100% valid Bangla pass, single-cue English leak detection pinpointing ID `[1]`, dropped cue detection, verbatim Arabic-to-English copy rejection, and Devanagari contamination rejection).
- Honesty disclaimer: V8.4 enforces **100% structural and target-script segment coverage** before marking a job `completed`; semantic nuance remains dependent on the chosen open/free LLM and can always be edited inline with `0.01 s` timing precision.
