-- SPDX-License-Identifier: Apache-2.0

-- Leads the Product Manager's, Project Manager's and Engineering Manager's starting descriptions
-- with each role's job, only where the role still has the description Fathom gave it.

UPDATE "fathom"."roles"
SET "description" = 'Says which features are wanted, for which customers, and when they''re needed. Can also edit the rest of the plan and releases. Approves or rejects drafts of both, and sees people''s General details and configuration.'
WHERE "key" = 'product-manager'
  AND "description" = 'Edits projects, proposals, features, milestones, releases, customers, and estimates across the whole plan, approves or rejects drafts of the plan and releases, and sees people''s General details and configuration.';
--> statement-breakpoint
UPDATE "fathom"."roles"
SET "description" = 'Plans the work and sees it through to delivery, editing projects, proposals, milestones, features, and releases. Sees people with their Personal and Confidential data and the hiring plan, and approves or rejects drafts of the data the role sees, including allocations and feature teams.'
WHERE "key" = 'project-manager'
  AND "description" = 'Edits the plan, sees people with their Personal and Confidential data and the hiring plan, and approves or rejects drafts of the data the role sees, including allocations and feature teams.';
--> statement-breakpoint
UPDATE "fathom"."roles"
SET "description" = 'Estimates features, chooses their feature teams, and allocates people to the work. Keeps feature teams, and can also edit the rest of the plan. Sees people, with everyone''s Personal and Confidential data, the hiring plan, and configuration.'
WHERE "key" = 'engineering-manager'
  AND "description" = 'Edits the plan and allocations, sees people, with everyone''s Personal and Confidential data, the hiring plan, and configuration, and edits feature teams and which team each feature has.';
