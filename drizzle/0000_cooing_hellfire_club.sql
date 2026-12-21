CREATE TABLE `crops` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`farmer_name` text NOT NULL,
	`location` text NOT NULL,
	`price` integer NOT NULL,
	`stock` integer NOT NULL,
	`photo_key` text,
	`fpo_name` text,
	`consented_at` integer,
	`active` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "stock_nonnegative" CHECK("crops"."stock" >= 0),
	CONSTRAINT "price_positive" CHECK("crops"."price" > 0)
);
--> statement-breakpoint
CREATE INDEX `idx_crops_owner` ON `crops` (`owner_id`);--> statement-breakpoint
CREATE INDEX `idx_crops_market` ON `crops` (`active`,`created_at`);--> statement-breakpoint
CREATE TABLE `orders` (
	`id` text PRIMARY KEY NOT NULL,
	`checkout_id` text NOT NULL,
	`crop_id` text NOT NULL,
	`buyer_id` text NOT NULL,
	`seller_id` text NOT NULL,
	`buyer_name` text NOT NULL,
	`buyer_phone` text NOT NULL,
	`crop_name` text NOT NULL,
	`farmer_name` text NOT NULL,
	`location` text NOT NULL,
	`qty` integer NOT NULL,
	`price` integer NOT NULL,
	`slot` text NOT NULL,
	`status` text DEFAULT 'Placed' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`crop_id`) REFERENCES `crops`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "qty_positive" CHECK("orders"."qty" > 0),
	CONSTRAINT "order_status" CHECK("orders"."status" IN ('Placed','Accepted','Ready','Delivered','Rejected','Cancelled'))
);
--> statement-breakpoint
CREATE INDEX `idx_orders_buyer` ON `orders` (`buyer_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `idx_orders_seller` ON `orders` (`seller_id`,`created_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_orders_checkout_crop` ON `orders` (`buyer_id`,`checkout_id`,`crop_id`);--> statement-breakpoint
CREATE TABLE `profiles` (
	`user_id` text NOT NULL,
	`role` text NOT NULL,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`location` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `role`),
	CONSTRAINT "valid_role" CHECK("profiles"."role" IN ('farmer','customer'))
);
