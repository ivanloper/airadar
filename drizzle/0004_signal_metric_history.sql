ALTER TABLE "signals" ADD COLUMN "prev_metrics" jsonb;--> statement-breakpoint
ALTER TABLE "signals" ADD COLUMN "prev_metrics_at" timestamp with time zone;
