CREATE TABLE `withdrawals` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`wallet_index` integer NOT NULL,
	`created_at` integer NOT NULL,
	`progress` text NOT NULL,
	`attempts` integer NOT NULL,
	`stopped` text,
	`rejected` text
);
--> statement-breakpoint
CREATE INDEX `withdrawals_wallet` ON `withdrawals` (`owner`,`wallet_index`,`created_at`);