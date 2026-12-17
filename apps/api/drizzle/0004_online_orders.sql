CREATE TYPE "public"."fulfillment_type" AS ENUM('delivery', 'pickup');--> statement-breakpoint
CREATE TYPE "public"."online_order_status" AS ENUM('new', 'confirmed', 'delivering', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."online_payment_method" AS ENUM('cod', 'bank_transfer');--> statement-breakpoint
CREATE TABLE "online_order_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"online_order_id" uuid NOT NULL,
	"line_no" smallint NOT NULL,
	"product_id" uuid NOT NULL,
	"barcode_id" uuid,
	"name" text NOT NULL,
	"unit_name" text NOT NULL,
	"unit_factor" numeric(14, 3) DEFAULT '1' NOT NULL,
	"quantity" numeric(14, 3) NOT NULL,
	"unit_price" bigint NOT NULL,
	"line_total" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "online_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"code" text NOT NULL,
	"status" "online_order_status" DEFAULT 'new' NOT NULL,
	"fulfillment" "fulfillment_type" NOT NULL,
	"payment_method" "online_payment_method" NOT NULL,
	"customer_name" text NOT NULL,
	"phone" text NOT NULL,
	"address" text,
	"note" text,
	"total" bigint NOT NULL,
	"sales_order_id" uuid,
	"cancel_reason" text,
	"handled_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "online_order_lines" ADD CONSTRAINT "online_order_lines_online_order_id_online_orders_id_fk" FOREIGN KEY ("online_order_id") REFERENCES "public"."online_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_order_lines" ADD CONSTRAINT "online_order_lines_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_order_lines" ADD CONSTRAINT "online_order_lines_barcode_id_product_barcodes_id_fk" FOREIGN KEY ("barcode_id") REFERENCES "public"."product_barcodes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_tenant_id_tenants_id_fk" FOREIGN KEY ("tenant_id") REFERENCES "public"."tenants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_sales_order_id_orders_id_fk" FOREIGN KEY ("sales_order_id") REFERENCES "public"."orders"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "online_orders" ADD CONSTRAINT "online_orders_handled_by_users_id_fk" FOREIGN KEY ("handled_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "online_order_lines_online_order_id_line_no_index" ON "online_order_lines" USING btree ("online_order_id","line_no");--> statement-breakpoint
CREATE UNIQUE INDEX "online_orders_tenant_id_code_index" ON "online_orders" USING btree ("tenant_id","code");--> statement-breakpoint
CREATE INDEX "online_orders_store_id_status_created_at_index" ON "online_orders" USING btree ("store_id","status","created_at");--> statement-breakpoint
CREATE INDEX "online_orders_phone_created_at_index" ON "online_orders" USING btree ("phone","created_at");