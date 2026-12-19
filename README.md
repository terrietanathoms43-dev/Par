# ParcelIQ
Independent capstone fallback in Par. Public tracking, staff registration, printable QR labels, scan history and delivery issue resolution.
## Run locally
Node 22+; `npm ci`, then `npm run dev`. Visit http://localhost:3021. Sample tracking: PQ-DEMO0001. Select a fictional staff role at /staff/sign-in. Local data persists in .parcel-data (git ignored). No real customer information.
`npm run typecheck`, `npm test`, `npm run lint`, `npm run build`.
For local production build testing: set PARCELIQ_DEMO=1 before starting. A remote PostgreSQL connection can be supplied through DATABASE_URL; do not use a real customer database. This demo does not yet have production identity, rate limiting, account management or hardened migrations. Keep demo hosting isolated. See docs/PLAN.md.
