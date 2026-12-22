## Summary

Describe what this pull request changes and why.

## Affected Surfaces

- [ ] `frontend/` (Web / PWA / Studio / SEO pages)
- [ ] `worker/` (Cloudflare Worker API / D1 migrations)
- [ ] `desktop/` (Windows Electron shell)
- [ ] `mobile/` (Android Capacitor / Media3)
- [ ] `backend/` (Optional local Python backend)
- [ ] Documentation / Governance

## Verification Performed

List exact commands executed and observed results (do not check boxes for checks you did not run):

- [ ] `node scripts/sync-version.mjs --check`
- [ ] `cd frontend && npm run build`
- [ ] `cd worker && npm run typecheck`
- [ ] `node --check desktop/main.cjs && node --check desktop/preload.cjs`
- [ ] `cd backend && pytest -v`
- [ ] `cd mobile/android && ./gradlew testDebugUnitTest`

```text
Paste concise command output / exit codes here
```

## Licensing, Privacy & Guardrail Checklist

- [ ] All original source code I authored in this PR is contributed under the repository's MIT License ([`LICENSE`](../LICENSE); scope defined in [`docs/LICENSE_SCOPE.md`](../docs/LICENSE_SCOPE.md)).
- [ ] No API keys, signing keystores, `.env` files, or AI model weight binaries are included.
- [ ] Any new third-party dependencies are OSI-compatible and documented in `THIRD_PARTY_NOTICES.md`.
- [ ] Local-video privacy boundaries, opt-in provider consent gates, and zero-paid-fallback limits remain intact.
- [ ] UI changes adhere to `DESIGN.md` (WCAG AA contrast, `prefers-reduced-motion`, RTL safety).
