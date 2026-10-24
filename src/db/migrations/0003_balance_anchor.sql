ALTER TABLE accounts ADD `aliases` text DEFAULT '[]' NOT NULL;
--> statement-breakpoint
ALTER TABLE accounts ADD `balance_as_of` text;
