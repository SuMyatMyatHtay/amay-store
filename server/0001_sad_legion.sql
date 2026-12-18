CREATE TABLE `shop_record` (
	`collection` text NOT NULL,
	`id` text NOT NULL,
	`payload` text NOT NULL,
	`sort` integer NOT NULL,
	PRIMARY KEY(`collection`, `id`)
);
