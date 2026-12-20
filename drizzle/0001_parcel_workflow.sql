CREATE TABLE `scan_voids` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`event_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`reason` text NOT NULL,
	`created_at` integer NOT NULL,
	`request_id` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `scan_events`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scan_voids_event_id_unique` ON `scan_voids` (`event_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `void_once` ON `scan_voids` (`org_id`,`request_id`);--> statement-breakpoint
ALTER TABLE `scan_events` ADD `occurred_at` integer;--> statement-breakpoint
ALTER TABLE `issues` ADD `assignee` text REFERENCES staff(id);--> statement-breakpoint
ALTER TABLE `issues` ADD `resolved_at` integer;--> statement-breakpoint
ALTER TABLE `issues` ADD `source` text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `shipments` ADD `sender` text;--> statement-breakpoint
ALTER TABLE `shipments` ADD `recipient` text;--> statement-breakpoint
ALTER TABLE `shipments` ADD `origin` text;--> statement-breakpoint
ALTER TABLE `shipments` ADD `region` text;--> statement-breakpoint
ALTER TABLE `shipments` ADD `address` text;--> statement-breakpoint
ALTER TABLE `shipments` ADD `eta` text;
--> statement-breakpoint
-- Preserve original scans. Legacy exception scans already have a linked case.
UPDATE shipments SET status = (SELECT CASE e.status
 WHEN 'Registered' THEN 'Label created' WHEN 'Received' THEN 'Picked up'
 WHEN 'At facility' THEN 'In transit' ELSE e.status END
 FROM scan_events e WHERE e.shipment_id=shipments.id AND e.org_id=shipments.org_id AND e.status!='Exception'
 ORDER BY e.version DESC LIMIT 1),
 facility = (SELECT facility FROM scan_events WHERE shipment_id=shipments.id AND org_id=shipments.org_id AND status!='Exception' ORDER BY version DESC LIMIT 1),
 updated_at = (SELECT created_at FROM scan_events WHERE shipment_id=shipments.id AND org_id=shipments.org_id AND status!='Exception' ORDER BY version DESC LIMIT 1)
 WHERE status IN ('Registered','Received','At facility','Exception');
--> statement-breakpoint
UPDATE issues SET status=CASE WHEN status='In progress' THEN 'Investigating' ELSE status END,
 source=CASE WHEN type='Delivery exception' THEN 'automatic' ELSE source END,
 type=CASE type WHEN 'Delay' THEN 'Delayed' WHEN 'Damaged parcel' THEN 'Damaged'
 WHEN 'Missing parcel' THEN 'Lost' WHEN 'Incorrect address' THEN 'Address problem'
 WHEN 'Delivery exception' THEN 'Other' ELSE type END,
 resolved_at=CASE WHEN status='Resolved' THEN (SELECT max(created_at) FROM issue_activity WHERE issue_id=issues.id) END;
