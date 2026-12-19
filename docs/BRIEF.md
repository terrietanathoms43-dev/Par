# ParcelIQ — capstone fallback
ParcelIQ allows a customer to look up a shipment by tracking number, operations staff to build an append-only history with scans, and support to resolve problems. This standalone repo is intentionally separate from the team's primary repo.
## Journeys and boundaries
- Customer: enter a number → latest milestone and public timeline (under 30 seconds).
- Operations: register → printable QR → scan and record milestones (under 60 seconds).
- Support: view issues → inspect history → assign and resolve a case.
- Admin: review operational activity; staff provisioning is a later gated task.
Use only fictional demo data until the production identity and hosting configuration is approved. No GPS, payments, AI predictions, notifications or courier integrations in the first fallback slice.
