CREATE TABLE `category_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`dirty` integer DEFAULT 1 NOT NULL,
	`key` text NOT NULL,
	`category_id` text REFERENCES `categories`(`id`) ON DELETE SET NULL,
	`hits` integer DEFAULT 0 NOT NULL,
	`overrides` integer DEFAULT 0 NOT NULL,
	`last_used` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `category_rules_key_idx` ON `category_rules` (`key`);
--> statement-breakpoint
ALTER TABLE transactions ADD `merchant_code` text;
--> statement-breakpoint
ALTER TABLE transactions ADD `review_key` text;
--> statement-breakpoint
ALTER TABLE transactions ADD `auto_sorted` integer DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE transactions ADD `unsorted` integer DEFAULT false NOT NULL;
--> statement-breakpoint
CREATE INDEX `transactions_review_key_idx` ON `transactions` (`needs_review`, `review_key`);
