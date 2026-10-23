CREATE TABLE `accounts` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`dirty` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`institution` text,
	`last4` text,
	`opening_balance` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`dirty` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`icon` text DEFAULT 'CircleHelp' NOT NULL,
	`hue` text,
	`direction` text DEFAULT 'out' NOT NULL,
	`excluded_from_spending` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `counterparties` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`dirty` integer DEFAULT 1 NOT NULL,
	`name` text NOT NULL,
	`kind` text DEFAULT 'other' NOT NULL,
	`phone` text,
	`aliases` text DEFAULT '[]' NOT NULL,
	`hue` text
);
--> statement-breakpoint
CREATE INDEX `counterparties_name_idx` ON `counterparties` (`name`);--> statement-breakpoint
CREATE TABLE `ledger_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`dirty` integer DEFAULT 1 NOT NULL,
	`counterparty_id` text NOT NULL,
	`transaction_id` text,
	`amount` integer NOT NULL,
	`kind` text NOT NULL,
	`occurred_at` text NOT NULL,
	`due_on` text,
	`note` text,
	FOREIGN KEY (`counterparty_id`) REFERENCES `counterparties`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`transaction_id`) REFERENCES `transactions`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `ledger_entries_counterparty_idx` ON `ledger_entries` (`counterparty_id`);--> statement-breakpoint
CREATE TABLE `transactions` (
	`id` text PRIMARY KEY NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`dirty` integer DEFAULT 1 NOT NULL,
	`account_id` text,
	`to_account_id` text,
	`direction` text NOT NULL,
	`amount` integer NOT NULL,
	`occurred_at` text NOT NULL,
	`counterparty_id` text,
	`category_id` text,
	`note` text,
	`source` text DEFAULT 'manual' NOT NULL,
	`source_key` text,
	`balance_after` integer,
	`needs_review` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`to_account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`counterparty_id`) REFERENCES `counterparties`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `transactions_source_key_idx` ON `transactions` (`source_key`);--> statement-breakpoint
CREATE INDEX `transactions_occurred_at_idx` ON `transactions` (`occurred_at`);