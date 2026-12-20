# ParcelIQ operating decisions

The independent Par app uses a Sites Worker with D1 for shipments and staff approval. Customer bookmarks stay in Supabase. Staff password access uses a separately configured Supabase Auth issuer. Only an approved staff ID has access to the workspace. The hosted ChatGPT option remains available on Sites.

## Parcel events

New labels use PIQ, ten random symbols and a check character. Keep existing PQ- numbers unchanged. The browser, Worker, gateway and QR reader share the validator. Supabase also verifies the check character on bookmark writes.

| Current status | Allowed next scan |
| --- | --- |
| Label created | Picked up |
| Picked up | In transit |
| In transit | In transit, Out for delivery, Returned |
| Out for delivery | Delivered, Delivery attempted |
| Delivery attempted | Out for delivery, Returned |
| Delivered or Returned | Correct a mistake through the void form |

The timeline sorts by occurrence time with version as the tiebreaker. Registration creates the first event. A backdated scan must fit both adjacent events. The same status at the same city or region within five minutes is rejected. Exactly five minutes is accepted. UTC milliseconds store each instant. Staff enter times in Jamaica time. Estimated delivery is a calendar date.

Voids preserve the original row, operator, reason and timestamp. If a void would break the chain, staff must correct the dependent events first. Registration itself cannot be voided. The shipment projection and event or void commit in the same version-checked batch.

Legacy Registered, Received and At facility map to Label created, Picked up and In transit. Historical Exception entries remain available to staff with their cases. Public timelines omit them. Existing records without sender or address details stay incomplete until real data is available.

## Tracking contract

The portal posts JSON containing tracking to /api/track. Its gateway calls POST /api/tracking on Sites. The response contains result with tracking, status, facility, updatedAt, timeline, eta and needsAttention. Each timeline item has status, facility and createdAt (the event time). The public result excludes names, destination addresses, case details and staff notes. Use only a city or region in public location fields. The customer sees an issue notice until all associated cases are resolved.

Staff mutations use authenticated server actions. Assignment starts investigation. Resolution and reopening require notes. The dashboard counts affected parcels separately from the number of unresolved issues. Automated stale-parcel detection awaits a confirmed threshold.
