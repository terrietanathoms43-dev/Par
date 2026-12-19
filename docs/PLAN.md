# Operating decisions

- Use one D1 database per installation, one organization, and Sites-managed identity. Bind staff to the stable identity ID. The owner activates their account once. Other authenticated visitors can only request staff access until explicitly approved.
- The public route returns an exact, high-entropy tracking-number match. No recipient details, parcel description, destination, private note, issue or account fields are included. Limit valid-format lookups per minute and use no-store responses.
- Store registration and its first event in one batch. Use unique request keys and version-checked scan and issue updates to handle repeats and concurrent writers. An exception requires a reason and creates a case when no unresolved case exists. Case activity persists across resolution and reopening. Never rewrite the scan timeline.
- Use database totals for the overview and bounded pages for shipment and case lists. Keep the orange identity, neutral surfaces, desktop sidebar, mobile navigation, light and dark themes, and printable labels.
- Test schema and writes in isolated D1. Exercise compiled routes with isolated identities. Verify hosted identity, physical scanning, operational monitoring and restore procedures separately. No automatic outbound messaging or third-party courier data source is configured.
