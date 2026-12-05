CREATE TABLE "experiments" (
	"trend_id" integer PRIMARY KEY NOT NULL,
	"hypothesis" text NOT NULL,
	"status" text DEFAULT 'propuesto' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "experiments" ADD CONSTRAINT "experiments_trend_id_trends_id_fk" FOREIGN KEY ("trend_id") REFERENCES "public"."trends"("id") ON DELETE cascade ON UPDATE no action;
