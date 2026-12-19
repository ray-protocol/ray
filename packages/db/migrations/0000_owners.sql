CREATE TABLE `api_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`hash` text NOT NULL,
	`hint` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_keys_hash_unique` ON `api_keys` (`hash`);--> statement-breakpoint
CREATE INDEX `api_keys_owner` ON `api_keys` (`owner`,`created_at`);--> statement-breakpoint
CREATE TABLE `unified_wallets` (
	`owner` text NOT NULL,
	`wallet_index` integer NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`owner`, `wallet_index`)
);
