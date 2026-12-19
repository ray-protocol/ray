CREATE TABLE `payment_scans` (
	`chain` text NOT NULL,
	`receiving_address` text NOT NULL,
	`read_to` integer NOT NULL,
	`unread` text NOT NULL,
	PRIMARY KEY(`chain`, `receiving_address`)
);
--> statement-breakpoint
CREATE TABLE `payments` (
	`chain` text NOT NULL,
	`receiving_address` text NOT NULL,
	`transaction_hash` text NOT NULL,
	`log_index` integer NOT NULL,
	`sender` text NOT NULL,
	`amount` text NOT NULL,
	`block_number` integer NOT NULL,
	`paid_at` integer NOT NULL,
	PRIMARY KEY(`chain`, `transaction_hash`, `log_index`)
);
--> statement-breakpoint
CREATE INDEX `payments_receiving_address` ON `payments` (`receiving_address`,`paid_at`);