// SPDX-License-Identifier: Apache-2.0

// Projects in the UI tests: a seeded project's details, opened by its ID, which the page's own
// address names.

import type { Locator, Page } from "@playwright/test";

// Opens Projects at the details of the seeded project named, and gives them; a region named by a
// part of its name, as a project's details are titled with its ID before it.
export async function projectDetails(
  page: Page,
  name: string,
): Promise<Locator> {
  await page.goto("/projects");
  const id = await page.evaluate(async (wanted) => {
    const plan = (await (await fetch("/api/projects")).json()) as {
      projects: { id: string; name: string }[];
    };
    return plan.projects.find((project) => project.name === wanted)?.id;
  }, name);
  await page.goto(`/projects?open=${String(id)}`);
  return page.getByRole("region", { name });
}
