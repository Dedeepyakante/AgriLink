CREATE TABLE `admin_passwords` (
	`user_id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`salt` text NOT NULL,
	`hash` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`locked_until` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `approved_fpos` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`registration` text NOT NULL,
	`location` text NOT NULL,
	`evidence` text NOT NULL,
	`active` integer DEFAULT 1 NOT NULL,
	`reviewer` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_fpo_registration` ON `approved_fpos` (`registration`);--> statement-breakpoint
CREATE TABLE `site_sessions` (
	`hash` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`expires` integer NOT NULL,
	`kind` text NOT NULL
);
