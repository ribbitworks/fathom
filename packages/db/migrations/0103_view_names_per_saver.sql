-- SPDX-License-Identifier: Apache-2.0

-- Keeps shared view names unique only among the shared views each saver sees, which the server
-- checks, so a name taken by a view kept from a saver never tells them it exists.

DROP INDEX "fathom"."saved_views_shared_name_index";
