ALTER TABLE "tenants" ADD COLUMN "code" text NOT NULL;--> statement-breakpoint
ALTER TABLE "tenants" ADD CONSTRAINT "tenants_code_unique" UNIQUE("code");