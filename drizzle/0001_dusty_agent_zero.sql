CREATE TABLE `auth_challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`user_id` text,
	`kind` text NOT NULL,
	`expires` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `auth_sessions` (
	`jwt_hash` text PRIMARY KEY NOT NULL,
	`refresh_hash` text NOT NULL,
	`user_id` text NOT NULL,
	`expires` integer NOT NULL,
	`recovery` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_auth_refresh` ON `auth_sessions` (`refresh_hash`);--> statement-breakpoint
CREATE TABLE `crop_checks` (
	`crop_id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`reviewer` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`crop_id`) REFERENCES `crops`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "crop_check_status" CHECK("crop_checks"."status" IN ('pending','approved','rejected'))
);
--> statement-breakpoint
CREATE TABLE `farmer_checks` (
	`user_id` text PRIMARY KEY NOT NULL,
	`document_key` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`reviewer` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT "farmer_check_status" CHECK("farmer_checks"."status" IN ('pending','approved','rejected'))
);
--> statement-breakpoint
CREATE TABLE `market_rates` (
	`id` text PRIMARY KEY NOT NULL,
	`commodity` text NOT NULL,
	`market` text NOT NULL,
	`state` text NOT NULL,
	`variety` text NOT NULL,
	`price` integer NOT NULL,
	`date` text NOT NULL,
	`source` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_rates_commodity_date` ON `market_rates` (`commodity`,`date`);