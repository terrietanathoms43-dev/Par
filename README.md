# ParcelIQ

ParcelIQ handles parcel registration, label printing, scan history, tracking by number and case resolution. This is the independent Par repository. The separate team repository has no dependency on this project.

## Runtime

One site and one courier organization. The Next.js App Router components run on Vinext in a Cloudflare Worker. Sites supplies identity and a D1 database. The app never generates staff profiles, shipments or facilities on startup. Operations staff enter a public facility label for each scan. Do not put personal addresses, names or internal notes in that field.

The public lookup is a bearer link. Anyone with the full number can see the timestamps, milestones and public facilities. Only distribute tracking numbers to the intended recipients. Authenticated staff can inspect private details. Use the individual tracking link from the shipment page.

### Access

1. Set PARCELIQ_OWNER_EMAIL in the hosting environment as a secret for the single verified owner's email. Redeploy if this value changes. Do not add this value to source or the client.
2. Open /staff/sign-in with that account and choose Activate workspace. The unique owner key binds the administrator to their stable site user ID. Changing the variable later does not transfer the role.
3. Staff sign in with ChatGPT and request access. The administrator verifies their email in Team and grants Operations or Support. Disable an account in Team to block further access. Sign-in alone cannot grant staff permissions.
4. Operations can register parcels, record scans and open issues. Support can open, assign, annotate, resolve and reopen issues. Administrators have both sets of permissions.

Only run this Worker behind Sites' authenticated dispatch. A direct exposed Worker receiving untrusted identity headers is not a supported deployment. A GitHub push by itself does not deploy the site.

## Build and verify

Use Node 22.13 or newer, npm ci, npm run typecheck, npm run lint, npm test, npm run build and npm run test:worker. Backend tests use temporary Miniflare D1 databases. Account and parcel test records never enter the deployed database.

Use npm run db:generate for a schema change. Review the generated migration and commit its Drizzle metadata. Build before applying each pending SQL file once to local D1 with the following command, substituting the generated path.

    node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/<migration>.sql

Run npm run dev for local UI work. Mock sign-in is disabled. Use the integration tests for signed-in flows and verify the actual identity flow on the hosted app. Site publishing applies the versioned SQL files to hosted D1. Never reset a live database to fix a deployment.

## Release checks

- Check public lookup, signed-out staff redirection, first owner activation and staff approval.
- Register a genuine parcel, print its label, scan it on the devices staff use and compare the public history. Verify camera permission denial and manual entry.
- Confirm the backup retention policy and perform a recovery drill with an isolated copy before relying on the service as the only record. Review failed operations and monitor hosting limits as usage grows.
- Keep customer data out of logs and handle access or data retention changes with the owner.

## Customer tracking

The customer portal at https://parceliq-tracking.vercel.app uses the same React tracking screen and sends an exact number to its server-only /api/track endpoint. The Vercel function requests the fixed Sites POST /api/tracking route using the production-only sensitive variable PARCELIQ_SITE_API_TOKEN. That service credential is sent only to the configured ParcelIQ site and provides no staff identity. Never expose it to the browser, put it in Git or use it for any other origin.

Build with node tracking/build.mjs. Deploy only out/portal to the parceliq-tracking Vercel project, separately from the Sites Worker. If either hostname changes, update staff links, customer links and the fixed API origin together. Confirm authorization and unknown-number responses after a deployment. The staff workspace is https://parceliq.terrietanathoms43.chatgpt.site/staff/sign-in.

### Git-connected Vercel deployment

The Vercel project `par` serves https://par-dusky.vercel.app from the root of this repository. Keep the framework preset on Other. The root `vercel.json` runs `node tracking/build.mjs --static` and publishes only `out/customer`. The regular `npm run build` still builds the Sites Worker.

Only `/api/track` is rewritten to the existing customer API at https://parceliq-tracking.vercel.app/api/track. The `par` project needs no server credentials. Keep the standalone portal running for printed labels and the API. Changes to the standalone function still require a separate deployment of `out/portal`. Staff links go directly to the authenticated Sites workspace.

After publishing, open the production URL signed out. Confirm an unknown, well-formed tracking number returns “Parcel not found”, an authorized test lookup in an isolated database returns the public timeline, and the staff link leads to sign-in.

### Customer accounts

The public portal at https://par-dusky.vercel.app uses Supabase Auth with Google OAuth (PKCE) and an optional email sign-in link. Customer identity never grants staff permissions. Anyone may still track one number signed out. While signed in, submitting a valid number saves it automatically after a successful lookup. Opening a shared URL alone does not save it. An explicit guest save request can be held in that tab for 15 minutes during sign-in.

Apply the SQL in `supabase/migrations` to the customer project only. Supply `PARCELIQ_SUPABASE_URL` and `PARCELIQ_SUPABASE_PUBLISHABLE_KEY` to the Vercel production build. No secret key is used. Set the Auth site URL and allowed callback to `https://par-dusky.vercel.app/`. Enable Google in Supabase with the OAuth web client for this project and the Supabase provider callback URL. Configure email delivery and confirm the approved redirect before enabling email links for the general public.

The saved list contains a user ID, tracking number and save time. RLS restricts access to the owner. Removing a number never changes a shipment. The dashboard requests live public progress for up to eight visible parcels per page every minute, on resume and on reconnection. Test with two separate customer accounts before launch. Confirm that a scan appears on the first account and that the other account cannot read or delete the bookmark.

## Team workflow update

See [the tracking and correction rules](docs/PLAN.md) for the transition table and public response fields. Enter only a public city or region for scan locations. Recipient and address fields are private and appear on the staff label.

### Run locally with Docker

Run `docker compose up --build` and open http://localhost:8787. The container builds the Worker, applies pending local D1 migrations and keeps records in the parcel-data volume. The local workspace starts empty and ignores Sites identity headers. Use localhost for the Secure staff session cookie. This local Wrangler process is for development only.

For email login, provide PARCELIQ_STAFF_URL and PARCELIQ_STAFF_PUBLISHABLE_KEY in the Worker environment or local Compose environment. Use a staff Supabase Auth project with confirmed email accounts and password sign-in enabled. Provision staff in Auth. Do not supply a service key. On a fresh standalone installation set PARCELIQ_OWNER_EMAIL and PARCELIQ_STAFF_OWNER_ID to the verified administrator email and corresponding Supabase UUID before their first login. The original Sites owner remains the administrator of an existing workspace. New password identities request approval, even if an email matches an existing Sites account.

Local staff sessions expire within one hour. Sign-out deletes the server session. Disable staff in Team to withdraw access immediately. Provider changes alone do not close existing ParcelIQ sessions.

### Coordinated upgrade

1. Back up D1 and test the migrations on a copy. The application preserves previous labels, original scans and case history.
2. Apply the new SQL in supabase/migrations to the customer project after the original bookmark migration. Verify legacy and PIQ saves using two test accounts.
3. Publish both Vercel customer builds and the standalone gateway together with the updated Worker. Pause registration during the change. Publish the Worker with the two new D1 migrations in journal order. Keep both lookup hostnames available.
4. Before resuming registration, check legacy links, a new label, delivery retry, a void, a private case and resolution. Check a signed-out lookup and staff approval, logout and disabling a staff account. Use isolated test data outside production.

## Browser regression checks

After `npm ci` and `npm run build`, run `CHROMIUM_PATH=/path/to/chrome npm run test:browser`. An installed Playwright Chromium also works without the environment variable. Both suites use disposable data. The staff journey submits the real forms to the compiled Worker, with the identity provider simulated at the network boundary. It covers invalid submissions, print layout, scans, corrections, private issues, resolution and public delivery. The customer journey exercises the portal bundle with isolated provider, bookmark and tracking responses, including interrupted refreshes and removal on the final page. Live identity providers, physical camera scanning and printed output require separate checks.
