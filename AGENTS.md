# ParcelIQ builder handoff
Read docs/BRIEF.md and docs/PLAN.md. Reference: https://github.com/terrietanathoms43-dev/Apex-Team-Skills (planning, architecture, UI, recursive walkthrough). Do not touch ParcelIQ's separate team repo.
Use npm install, npm run dev, npm run typecheck, npm run test, npm run build. Keep UI neutral with one orange accent, responsive shell and accessible controls. Do not commit environment secrets or local DB data. All mutations validate session, scope by org, check role and transact. Preserve history. Build fully working application paths. Never introduce sample records, seeded accounts, mock sign-in or browser-only persistence for business records. Use isolated databases for tests. Run npm run test:worker after building. See README for setup.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
