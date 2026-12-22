# Bayan Studio — Generation Reliability & Resilience Report (V8.4)

## 1. Root Causes Found in Intermittent Generate Failures
1. **Race with slow mobile health boot (`frontend/src/main.ts:2544`):** Clicking Generate before initial `loadHealth()` finished caused `this.health?.ai_mode === "cloud_ai"` to evaluate `false`, erroneously attempting heavy local browser WASM on low-RAM phones or toggling button disable state unexpectedly.
2. **Unexplained disabled button (`main.ts:2044`):** `submitBtn.disabled = !hasMedia || missingConsent` gave no visible text hint explaining why Generate was disabled.
3. **No double-click submission lock:** Rapid taps on mobile or Enter + Click could invoke `handleCreateProject()` twice simultaneously.
4. **No in-flight `fetch()` cancellation or offline recovery (`cloudAiClient.ts:1226`):** Clicking Cancel did not abort an active chunk upload, and transient mobile network blips had only 1 fixed 1.5s retry.
5. **No chunk checkpointing or reload recovery (`browserBackend.ts`):** Refreshing the tab or mobile background suspension left jobs stuck permanently in `"transcribing"` and lost every already-completed chunk.

## 2. V8.4 Fixes Implemented
- **Re-entry Lock & Boot Synchronization:** Added `isSubmittingJob` guard and `await this.healthInitPromise` inside `handleCreateProject()`, plus live `#submit-disabled-hint` explaining exact prerequisites.
- **Honest Processing State Machine (`types.ts`):** Explicit states (`validating`, `preparing`, `queued`, `extracting`, `uploading`, `transcribing`, `translating`, `validating_translation`, `partial_translation`, `completed`, `failed`, `cancelled`) backed by real chunk progress rather than fabricated percentages.
- **Per-Chunk IndexedDB Checkpoints (`cloud_ckpt_v84:<jobId>`):** Each completed chunk persists immediately to IndexedDB; retries skip completed chunks cleanly with zero wasted ASR quota.
- **Orphaned Job Recovery (`browserRecoverInterruptedWork`):** On Studio startup, any active job/export left behind by a reload/crash transitions cleanly to a recoverable state directing the user to resume from saved checkpoints.
- **Active Abort & Mobile Reconnect Backoff:** A 250ms cancel watcher aborts in-flight `fetch()` immediately; transient 5xx/408/network drops retry up to 3 times with exponential backoff, jitter, `Retry-After` parsing, and `navigator.onLine` reconnect waiting.
