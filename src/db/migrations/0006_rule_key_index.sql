-- Two phones can learn the same rule before they sync; cleanup merges them, so the key can't be unique.
DROP INDEX IF EXISTS `category_rules_key_idx`;
--> statement-breakpoint
CREATE INDEX `category_rules_key_idx` ON `category_rules` (`key`);
