Decisions are locked for the initial fallback slice; later production decisions require team approval.
# ParcelIQ plan
Owner context: separate fallback repository Par, guidance from Apex-Team-Skills, responsive app with dark/light themes and subtle parcel-themed decoration.
## Decision log
- 2026-12-19: Orange brand from the capstone brief, neutral Apex surfaces, desktop sidebar + mobile bottom navigation. 
- Local PostgreSQL-compatible PGlite is the default for a runnable, isolated demo; a DATABASE_URL enables PostgreSQL via Drizzle. No cloud project or paid service assumed.
- Demo staff sessions use short-lived hashed-token database sessions; migrate to Better Auth/SSO before real customer use. No public signup. Demo mode must not accept real data.
## Routes
/ public tracking, /staff/sign-in staff/demo sign-in, /staff operations home, /staff/shipments searchable list, /staff/shipments/[id] detail and label, /staff/scan scan and manual entry, /staff/issues issues queue.
## Data & roles
One demo organisation initially, all staff reads and writes scoped by session org ID. Operations can register and scan; support can create and resolve cases; admin can do both. Public reads by high-entropy tracking code return an allowlisted DTO only. No recipient/address fields needed in demo.
Shipments, scan events, issues, issue activity, staff and sessions. Events and activity append only. Server transactions record updates together. Retries deduplicate via unique request id. Status transitions validated on server; terminal states cannot be changed. An exception auto-opens a case.
## Phases
A Foundation: local database, session login, role-aware shell, mobile/dark tokens. Proof: signed-in persona routes.
B Core: capture tracking events, QR labels, public lookup, issue cases. Proof: create → scan → track → failed delivery → case resolution.
C Hardening: shared database deployment, managed auth, staff administration, rate limiting, corrections, CI required checks; no real customers until complete.
## Verification
Typecheck, production build, pure transition/permission tests, browser walkthrough at 390×844 and 1280×900 with light/dark. Report gaps rather than claiming completion. No force push to main.

## Visual refinement
- 2026-12-19: Refine the public journey to place tracking results above the fold, add a status-accurate milestone tracker, and make overview metrics actionable. Keep one orange brand accent, an editorial courier photograph, subdued logistic motifs, a responsive navigation and both themes. No fabricated metrics or changes to the delivery model.
