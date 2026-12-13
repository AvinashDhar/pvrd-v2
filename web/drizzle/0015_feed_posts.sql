CREATE TABLE `feed_posts` (
	`id` varchar(36) NOT NULL,
	`author_admin_id` varchar(36),
	`title` varchar(200),
	`body` text NOT NULL,
	`audience` enum('all','retailer','contractor','consumer','trade') NOT NULL DEFAULT 'all',
	`status` enum('draft','published','archived') NOT NULL DEFAULT 'draft',
	`pinned` boolean NOT NULL DEFAULT false,
	`link_type` enum('none','product','offer','catalogue','url') NOT NULL DEFAULT 'none',
	`link_id` varchar(64),
	`link_url` text,
	`cta_label` varchar(80),
	`publish_at` datetime,
	`expires_at` datetime,
	`created_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	`updated_at` datetime NOT NULL DEFAULT (utc_timestamp()),
	CONSTRAINT `feed_posts_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
ALTER TABLE `feed_posts` ADD CONSTRAINT `feed_posts_author_admin_id_admins_id_fk` FOREIGN KEY (`author_admin_id`) REFERENCES `admins`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `feed_posts_status_idx` ON `feed_posts` (`status`);--> statement-breakpoint
CREATE INDEX `feed_posts_audience_idx` ON `feed_posts` (`audience`);--> statement-breakpoint
CREATE INDEX `feed_posts_publish_idx` ON `feed_posts` (`publish_at`);--> statement-breakpoint

CREATE TABLE `feed_post_images` (
	`id` varchar(36) NOT NULL,
	`post_id` varchar(36) NOT NULL,
	`url` text NOT NULL,
	`object_key` varchar(255),
	`sort_order` int NOT NULL DEFAULT 0,
	CONSTRAINT `feed_post_images_id` PRIMARY KEY(`id`)
);--> statement-breakpoint
ALTER TABLE `feed_post_images` ADD CONSTRAINT `feed_post_images_post_id_feed_posts_id_fk` FOREIGN KEY (`post_id`) REFERENCES `feed_posts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `feed_post_images_post_idx` ON `feed_post_images` (`post_id`);
