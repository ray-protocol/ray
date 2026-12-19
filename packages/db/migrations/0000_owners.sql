CREATE TABLE `api_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`hash` text NOT NULL,
	`hint` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `api_keys_hash_unique` ON `api_keys` (`hash`);--> statement-breakpoint
CREATE TABLE `unified_wallets` (
	`wallet_index` integer PRIMARY KEY NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "wallet_index_in_range" CHECK("unified_wallets"."wallet_index" BETWEEN 0 AND 2)
);
