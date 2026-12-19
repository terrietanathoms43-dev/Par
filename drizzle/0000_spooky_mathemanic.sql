CREATE TABLE `access_log` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`staff_id` text NOT NULL,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`staff_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `issue_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`issue_id` text NOT NULL,
	`actor_id` text NOT NULL,
	`note` text NOT NULL,
	`created_at` integer NOT NULL,
	`version` integer NOT NULL,
	`request_id` text NOT NULL,
	FOREIGN KEY (`issue_id`) REFERENCES `issues`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `case_version` ON `issue_activity` (`issue_id`,`version`);--> statement-breakpoint
CREATE UNIQUE INDEX `action_once` ON `issue_activity` (`org_id`,`request_id`);--> statement-breakpoint
CREATE TABLE `scan_events` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`shipment_id` text NOT NULL,
	`status` text NOT NULL,
	`facility` text NOT NULL,
	`note` text NOT NULL,
	`actor_id` text NOT NULL,
	`request_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`version` integer NOT NULL,
	FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`actor_id`) REFERENCES `staff`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `scan_once` ON `scan_events` (`org_id`,`request_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `parcel_version` ON `scan_events` (`shipment_id`,`version`);--> statement-breakpoint
CREATE TABLE `issues` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`shipment_id` text NOT NULL,
	`type` text NOT NULL,
	`priority` text NOT NULL,
	`description` text NOT NULL,
	`owner` text,
	`resolution` text,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`version` integer DEFAULT 0 NOT NULL,
	`request_id` text NOT NULL,
	FOREIGN KEY (`shipment_id`) REFERENCES `shipments`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `case_queue` ON `issues` (`org_id`,`status`,`created_at`);--> statement-breakpoint
CREATE INDEX `shipment_cases` ON `issues` (`shipment_id`,`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `case_once` ON `issues` (`org_id`,`request_id`);--> statement-breakpoint
CREATE TABLE `request_limits` (
	`id` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `expired` ON `request_limits` (`expires`);--> statement-breakpoint
CREATE TABLE `shipments` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`tracking` text NOT NULL,
	`description` text NOT NULL,
	`destination` text NOT NULL,
	`facility` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`request_id` text NOT NULL,
	`version` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `shipments_tracking_unique` ON `shipments` (`tracking`);--> statement-breakpoint
CREATE INDEX `by_status` ON `shipments` (`org_id`,`status`);--> statement-breakpoint
CREATE INDEX `by_updated` ON `shipments` (`org_id`,`updated_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `register_once` ON `shipments` (`org_id`,`request_id`);--> statement-breakpoint
CREATE TABLE `staff` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`owner_key` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_owner_key_unique` ON `staff` (`owner_key`);--> statement-breakpoint
CREATE INDEX `staff_org` ON `staff` (`org_id`,`role`);