-- Additive / backward-compatible foundation for OM PVRD master requirements.
-- No existing rows are deleted. New columns are nullable or have safe defaults.
-- Backfills mirror existing product↔ category relationships and seed codes.

ALTER TABLE `users` ADD `whatsapp` varchar(32);--> statement-breakpoint
ALTER TABLE `users` ADD `state` varchar(120);--> statement-breakpoint
ALTER TABLE `users` ADD `pin_code` varchar(12);--> statement-breakpoint
ALTER TABLE `users` ADD `address_line1` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD `address_line2` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD `carpenter_code` varchar(8);--> statement-breakpoint
ALTER TABLE `users` ADD `referral_code` varchar(16);--> statement-breakpoint
ALTER TABLE `users` ADD `referred_by_user_id` varchar(36);--> statement-breakpoint
ALTER TABLE `users` ADD `created_by_admin_id` varchar(36);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_carpenter_code_unique` UNIQUE(`carpenter_code`);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_referral_code_unique` UNIQUE(`referral_code`);--> statement-breakpoint
CREATE INDEX `users_referred_by_idx` ON `users` (`referred_by_user_id`);--> statement-breakpoint

ALTER TABLE `categories` ADD `sort_order` int NOT NULL DEFAULT 0;--> statement-breakpoint
CREATE INDEX `categories_sort_idx` ON `categories` (`sort_order`,`name`);--> statement-breakpoint

ALTER TABLE `subcategories` ADD `parent_id` varchar(36);--> statement-breakpoint
CREATE INDEX `subcategories_parent_idx` ON `subcategories` (`parent_id`);--> statement-breakpoint

ALTER TABLE `products` ADD `product_code` varchar(64);--> statement-breakpoint
ALTER TABLE `products` ADD `contractor_price` decimal(12,2);--> statement-breakpoint
ALTER TABLE `products` ADD `consumer_price` decimal(12,2);--> statement-breakpoint
ALTER TABLE `products` ADD `favourite_count` int NOT NULL DEFAULT 0;--> statement-breakpoint
ALTER TABLE `products` ADD `attributes_list` json;--> statement-breakpoint
CREATE INDEX `products_product_code_idx` ON `products` (`product_code`);--> statement-breakpoint
CREATE INDEX `products_favourite_count_idx` ON `products` (`favourite_count`);--> statement-breakpoint

-- Backfill consumer/contractor absolute prices without overwriting future explicit values.
UPDATE `products`
SET `consumer_price` = `mrp`
WHERE `consumer_price` IS NULL;--> statement-breakpoint
UPDATE `products`
SET `contractor_price` = `price`
WHERE `contractor_price` IS NULL;--> statement-breakpoint

-- Pull product_code from attributes JSON when historically stored there (no overwrite if column already set).
UPDATE `products`
SET `product_code` = NULLIF(JSON_UNQUOTE(JSON_EXTRACT(`attributes`, '$.productCode')), '')
WHERE `product_code` IS NULL
  AND JSON_EXTRACT(`attributes`, '$.productCode') IS NOT NULL;--> statement-breakpoint

UPDATE `products`
SET `attributes_list` = JSON_ARRAY()
WHERE `attributes_list` IS NULL;--> statement-breakpoint

CREATE TABLE `product_categories` (
	`product_id` varchar(36) NOT NULL,
	`category_id` varchar(36) NOT NULL,
	`subcategory_id` varchar(36),
	`is_primary` boolean NOT NULL DEFAULT false,
	CONSTRAINT `product_categories_product_id_category_id_pk` PRIMARY KEY(`product_id`,`category_id`)
);--> statement-breakpoint
CREATE INDEX `product_categories_category_idx` ON `product_categories` (`category_id`);--> statement-breakpoint
CREATE INDEX `product_categories_subcategory_idx` ON `product_categories` (`subcategory_id`);--> statement-breakpoint

-- Mirror existing primary category assignment; keeps one product record.
INSERT INTO `product_categories` (`product_id`, `category_id`, `subcategory_id`, `is_primary`)
SELECT `id`, `category_id`, `subcategory_id`, true FROM `products`
WHERE `category_id` IS NOT NULL;--> statement-breakpoint

ALTER TABLE `loyalty_transactions` ADD `source_type` varchar(40);--> statement-breakpoint
ALTER TABLE `loyalty_transactions` ADD `source_id` varchar(64);--> statement-breakpoint
ALTER TABLE `loyalty_transactions` ADD `product_id` varchar(36);--> statement-breakpoint
ALTER TABLE `loyalty_transactions` ADD `order_item_id` varchar(36);--> statement-breakpoint
ALTER TABLE `loyalty_transactions` ADD `expires_at` datetime;--> statement-breakpoint
CREATE INDEX `loyalty_tx_source_idx` ON `loyalty_transactions` (`source_type`,`source_id`);--> statement-breakpoint
CREATE INDEX `loyalty_tx_expires_idx` ON `loyalty_transactions` (`expires_at`);--> statement-breakpoint

CREATE TABLE `loyalty_batches` (
	`id` varchar(36) NOT NULL,
	`wallet_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`points_original` int NOT NULL,
	`points_remaining` int NOT NULL,
	`source_type` varchar(40) NOT NULL,
	`source_id` varchar(64),
	`earned_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	`expires_at` datetime NOT NULL,
	CONSTRAINT `loyalty_batches_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `loyalty_batches_wallet_idx` ON `loyalty_batches` (`wallet_id`);--> statement-breakpoint
CREATE INDEX `loyalty_batches_expires_idx` ON `loyalty_batches` (`expires_at`);--> statement-breakpoint

CREATE TABLE `loyalty_line_points` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`order_id` varchar(36) NOT NULL,
	`order_item_id` varchar(36) NOT NULL,
	`product_id` varchar(36),
	`points_earned` int NOT NULL,
	`points_deducted` int NOT NULL DEFAULT 0,
	`selling_rate` decimal(12,2) NOT NULL,
	`trade_price` decimal(12,2) NOT NULL,
	`eligible` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `loyalty_line_points_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `loyalty_line_order_idx` ON `loyalty_line_points` (`order_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `loyalty_line_item_uidx` ON `loyalty_line_points` (`order_item_id`);--> statement-breakpoint

CREATE TABLE `carpenter_associations` (
	`id` varchar(36) NOT NULL,
	`customer_id` varchar(36) NOT NULL,
	`carpenter_id` varchar(36) NOT NULL,
	`carpenter_code` varchar(8) NOT NULL,
	`started_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	`expires_at` datetime NOT NULL,
	CONSTRAINT `carpenter_associations_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `carpenter_assoc_customer_idx` ON `carpenter_associations` (`customer_id`);--> statement-breakpoint
CREATE INDEX `carpenter_assoc_carpenter_idx` ON `carpenter_associations` (`carpenter_id`);--> statement-breakpoint

CREATE TABLE `referral_rewards` (
	`id` varchar(36) NOT NULL,
	`referrer_id` varchar(36) NOT NULL,
	`referred_id` varchar(36) NOT NULL,
	`order_id` varchar(36) NOT NULL,
	`points_awarded` int NOT NULL,
	`points_clawed_back` int NOT NULL DEFAULT 0,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `referral_rewards_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE UNIQUE INDEX `referral_rewards_referred_uidx` ON `referral_rewards` (`referred_id`);--> statement-breakpoint
CREATE INDEX `referral_rewards_referrer_idx` ON `referral_rewards` (`referrer_id`);--> statement-breakpoint

CREATE TABLE `loyalty_milestones` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`milestone_points` int NOT NULL,
	`bonus_points` int NOT NULL,
	`awarded_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `loyalty_milestones_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE UNIQUE INDEX `loyalty_milestones_user_milestone_uidx` ON `loyalty_milestones` (`user_id`,`milestone_points`);--> statement-breakpoint

CREATE TABLE `favourites` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`variant_id` varchar(36),
	`variant_key` varchar(36) NOT NULL DEFAULT '',
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `favourites_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE UNIQUE INDEX `favourites_user_product_variant_uidx` ON `favourites` (`user_id`,`product_id`,`variant_key`);--> statement-breakpoint
CREATE INDEX `favourites_product_idx` ON `favourites` (`product_id`);--> statement-breakpoint
CREATE INDEX `favourites_user_idx` ON `favourites` (`user_id`);--> statement-breakpoint

CREATE TABLE `gallery_assets` (
	`id` varchar(36) NOT NULL,
	`kind` enum('product','category','brand') NOT NULL,
	`name` varchar(255) NOT NULL,
	`url` text NOT NULL,
	`object_key` varchar(255),
	`category_id` varchar(36),
	`subcategory_id` varchar(36),
	`brand_id` varchar(36),
	`product_id` varchar(36),
	`sku` varchar(64),
	`product_code` varchar(64),
	`uploaded_by_admin_id` varchar(36),
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `gallery_assets_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `gallery_kind_idx` ON `gallery_assets` (`kind`);--> statement-breakpoint
CREATE INDEX `gallery_category_idx` ON `gallery_assets` (`category_id`);--> statement-breakpoint
CREATE INDEX `gallery_brand_idx` ON `gallery_assets` (`brand_id`);--> statement-breakpoint
CREATE INDEX `gallery_sku_idx` ON `gallery_assets` (`sku`);--> statement-breakpoint
CREATE INDEX `gallery_product_code_idx` ON `gallery_assets` (`product_code`);--> statement-breakpoint
CREATE INDEX `gallery_name_idx` ON `gallery_assets` (`name`);--> statement-breakpoint

CREATE TABLE `sales_orders` (
	`id` varchar(36) NOT NULL,
	`reference` varchar(20) NOT NULL,
	`customer_id` varchar(36),
	`customer_name` varchar(160) NOT NULL,
	`customer_mobile` varchar(32) NOT NULL,
	`customer_address` text,
	`created_by_admin_id` varchar(36),
	`created_by_name` varchar(160) NOT NULL,
	`status` enum('saved','shared','cancelled') NOT NULL DEFAULT 'saved',
	`is_edited` boolean NOT NULL DEFAULT false,
	`remarks` text,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	`updated_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `sales_orders_id` PRIMARY KEY(`id`),
	CONSTRAINT `sales_orders_reference_unique` UNIQUE(`reference`)
);--> statement-breakpoint
CREATE INDEX `sales_orders_customer_idx` ON `sales_orders` (`customer_id`);--> statement-breakpoint
CREATE INDEX `sales_orders_mobile_idx` ON `sales_orders` (`customer_mobile`);--> statement-breakpoint
CREATE INDEX `sales_orders_created_idx` ON `sales_orders` (`created_at`);--> statement-breakpoint

CREATE TABLE `sales_order_versions` (
	`id` varchar(36) NOT NULL,
	`order_id` varchar(36) NOT NULL,
	`version_number` int NOT NULL,
	`remarks` text,
	`snapshot` json NOT NULL,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	`updated_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `sales_order_versions_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE UNIQUE INDEX `sales_order_versions_order_version_uidx` ON `sales_order_versions` (`order_id`,`version_number`);--> statement-breakpoint

CREATE TABLE `sales_order_items` (
	`id` varchar(36) NOT NULL,
	`order_id` varchar(36) NOT NULL,
	`version_number` int NOT NULL,
	`product_id` varchar(36),
	`variant_id` varchar(36),
	`is_manual` boolean NOT NULL DEFAULT false,
	`particular` varchar(255) NOT NULL,
	`quantity` decimal(12,2) NOT NULL,
	`unit` varchar(16) NOT NULL,
	`quoted_rate` decimal(12,2),
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `sales_order_items_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `sales_order_items_order_version_idx` ON `sales_order_items` (`order_id`,`version_number`);--> statement-breakpoint

CREATE TABLE `admin_mobile_otps` (
	`id` varchar(36) NOT NULL,
	`admin_id` varchar(36) NOT NULL,
	`mobile` varchar(32) NOT NULL,
	`code_hash` varchar(128) NOT NULL,
	`expires_at` datetime NOT NULL,
	`verified_at` datetime,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `admin_mobile_otps_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
CREATE INDEX `admin_mobile_otps_admin_idx` ON `admin_mobile_otps` (`admin_id`);--> statement-breakpoint

CREATE TABLE `admin_mobile_sessions` (
	`id` varchar(36) NOT NULL,
	`admin_id` varchar(36) NOT NULL,
	`token_hash` varchar(128) NOT NULL,
	`expires_at` datetime NOT NULL,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `admin_mobile_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `admin_mobile_sessions_token_hash_unique` UNIQUE(`token_hash`)
);--> statement-breakpoint
CREATE INDEX `admin_mobile_sessions_admin_idx` ON `admin_mobile_sessions` (`admin_id`);--> statement-breakpoint

CREATE TABLE `price_lists` (
	`id` varchar(36) NOT NULL,
	`title` varchar(200) NOT NULL,
	`file_url` text NOT NULL,
	`file_key` varchar(255),
	`uploaded_by_admin_id` varchar(36),
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `price_lists_id` PRIMARY KEY(`id`)
);--> statement-breakpoint

-- Seed referral codes for existing users (deterministic from id prefix; uniqueness via unique index).
UPDATE `users`
SET `referral_code` = UPPER(SUBSTRING(REPLACE(`id`, '-', ''), 1, 8))
WHERE `referral_code` IS NULL;--> statement-breakpoint

-- Seed carpenter codes for existing contractors: first 4 letters of name + last 4 of mobile.
UPDATE `users`
SET `carpenter_code` = CONCAT(
  UPPER(LEFT(REGEXP_REPLACE(COALESCE(`name`, 'CARP'), '[^A-Za-z]', ''), 4)),
  RIGHT(REGEXP_REPLACE(COALESCE(`mobile`, '0000'), '[^0-9]', ''), 4)
)
WHERE `user_type` = 'contractor' AND `carpenter_code` IS NULL;--> statement-breakpoint

-- Resolve rare carpenter_code collisions by appending a digit from id.
UPDATE `users` `u`
INNER JOIN (
  SELECT `carpenter_code`
  FROM `users`
  WHERE `carpenter_code` IS NOT NULL
  GROUP BY `carpenter_code`
  HAVING COUNT(*) > 1
) `d` ON `d`.`carpenter_code` = `u`.`carpenter_code`
SET `u`.`carpenter_code` = CONCAT(LEFT(`u`.`carpenter_code`, 7), UPPER(SUBSTRING(REPLACE(`u`.`id`, '-', ''), 1, 1)))
WHERE `u`.`user_type` = 'contractor';
