ALTER TABLE `admins` ADD `mobile` varchar(32);
CREATE UNIQUE INDEX `admins_mobile_uidx` ON `admins` (`mobile`);

CREATE TABLE `product_reviews` (
	`id` varchar(36) NOT NULL,
	`product_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`rating` int NOT NULL,
	`comment` text,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `product_reviews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `product_reviews` ADD CONSTRAINT `product_reviews_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `product_reviews` ADD CONSTRAINT `product_reviews_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX `product_reviews_product_idx` ON `product_reviews` (`product_id`);
--> statement-breakpoint
CREATE INDEX `product_reviews_user_idx` ON `product_reviews` (`user_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `product_reviews_user_product_uidx` ON `product_reviews` (`user_id`,`product_id`);
