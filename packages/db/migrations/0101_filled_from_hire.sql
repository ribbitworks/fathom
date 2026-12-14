-- SPDX-License-Identifier: Apache-2.0

-- The planned hire whose fill moved an allocation to its person, and the months it moved.

ALTER TABLE "fathom"."allocations" ADD COLUMN "filled_from_hire_id" uuid;--> statement-breakpoint
ALTER TABLE "fathom"."allocations" ADD COLUMN "filled_from_months" jsonb;--> statement-breakpoint
ALTER TABLE "fathom"."allocations" ADD CONSTRAINT "allocations_filled_from_hire_id_planned_hires_id_fk" FOREIGN KEY ("filled_from_hire_id") REFERENCES "fathom"."planned_hires"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fathom"."allocations" ADD CONSTRAINT "allocations_filled_from_months" CHECK ("fathom"."allocations"."filled_from_hire_id" IS NULL OR "fathom"."allocations"."filled_from_months" IS NOT NULL);
