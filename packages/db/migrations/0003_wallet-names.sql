CREATE TABLE `__new_unified_wallets` (
	`owner` text NOT NULL,
	`wallet_index` integer NOT NULL,
	`name` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`owner`, `wallet_index`)
);
--> statement-breakpoint
INSERT INTO `__new_unified_wallets` (`owner`, `wallet_index`, `name`, `created_at`) SELECT `owner`, `wallet_index`, 'Wallet ' || (`wallet_index` + 1), `created_at` FROM `unified_wallets`;
--> statement-breakpoint
DROP TABLE `unified_wallets`;
--> statement-breakpoint
ALTER TABLE `__new_unified_wallets` RENAME TO `unified_wallets`;
