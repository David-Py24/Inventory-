CREATE TABLE "notebook_archives" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"title" text NOT NULL,
	"period_label" text DEFAULT '' NOT NULL,
	"start_date" text NOT NULL,
	"end_date" text NOT NULL,
	"total_pages" integer DEFAULT 160 NOT NULL,
	"encoded_pages" integer DEFAULT 0 NOT NULL,
	"storage_location" text DEFAULT 'Active Counter Desk' NOT NULL,
	"status" text DEFAULT 'Prep' NOT NULL,
	"verified_date" text,
	"verified_by" text,
	"notes" text,
	"created_at" text NOT NULL,
	CONSTRAINT "notebook_archives_code_unique" UNIQUE("code")
);
