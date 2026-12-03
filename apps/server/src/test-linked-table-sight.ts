// SPDX-License-Identifier: Apache-2.0

// Shared setup for the tests of a Record column linking to the other table: a test server, columns
// linking People and Features, the records they link, and helpers to read and change them.

import {
  type Field,
  type Permission,
  type Person,
  type ProjectPlan,
  type Role,
  startingRoles,
} from "@fathom/shared";
import {
  approvedPerson,
  ok,
  sender,
  startTestApp,
  type TestApp,
  testPosition,
  unique,
} from "./test-app.ts";

export let test: TestApp;
export const send = sender(() => test);

// Roles that see one of People and Features but not the other.
export const peopleOnly: Permission[] = ["people:view"];
export const featuresOnly: Permission[] = ["plan:view", "features:view"];
// Sees Features and People, and adds columns to both.
export const bothEditor: Permission[] = [
  ...startingRoles["workforce-administrator"].permissions,
  "features:edit",
];
// Approves features without seeing People.
export const featureApprover: Permission[] = [
  "features:approve",
  "features:view",
];

export const setUp = {
  feature: "",
  person: "",
  linked: [] as string[],
  linkingFeature: "",
  onPeople: undefined as Field | undefined,
  onFeatures: undefined as Field | undefined,
  onActivities: undefined as Field | undefined,
};
export const onPeople = () => setUp.onPeople as Field;
export const onFeatures = () => setUp.onFeatures as Field;
// The people the plan's columns link to, made before the tests.
export const lead = (index: number) => setUp.linked.at(index) as string;

export const cookieOf = async (role: Role | Permission[]) =>
  (await test.signedIn(role)).cookie;

export async function approve(body: object) {
  await ok(
    await send(
      await cookieOf("engineering-director"),
      "POST",
      "/api/drafts/approval",
      body,
    ),
  );
}

// A column linking to a table, published and approved unless asked otherwise.
export async function linkedColumn(
  cookie: string,
  table: "people" | "features" | "activities",
  linkedTable: "people" | "features",
  {
    publish = true,
    approved = publish,
  }: { publish?: boolean; approved?: boolean } = {},
): Promise<Field> {
  const { field } = await ok<{ field: Field }>(
    await send(
      cookie,
      "POST",
      `/api/${table}/columns`,
      {
        name: unique("Fictional Link"),
        type: "record",
        visibility: "general",
        linkedTable,
      },
      { publish },
    ),
    201,
  );
  if (approved) await test.approveLists();
  return field;
}

export async function addedFeature(record: object = {}) {
  const name = unique("Fictional Feature");
  const { plan } = await ok<{ plan: ProjectPlan }>(
    await send(await cookieOf("product-manager"), "POST", "/api/features", {
      records: [{ name, ...record }],
    }),
    201,
  );
  const id = String(plan.features.find((one) => one.name === name)?.id);
  await approve({ records: [{ type: "feature", id }] });
  return { id, name };
}

export async function addedPerson(cookie: string, linked: object = {}) {
  const { ids } = await ok<{ ids: string[] }>(
    await send(cookie, "POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Person"),
          employeeId: unique("F"),
          positionId: testPosition,
          linked,
        },
      ],
    }),
    201,
  );
  const id = String(ids[0]);
  await approve({ people: [id] });
  return id;
}

export const plan = async (role: Role | Permission[]) =>
  ok<ProjectPlan>(await send(await cookieOf(role), "GET", "/api/projects"));

export async function personAs(role: Role | Permission[], id: string) {
  const { people } = await ok<{ people: Person[] }>(
    await send(await cookieOf(role), "GET", "/api/people"),
  );
  return people.find((person) => person.id === id);
}

// Changes a feature's link, as a draft, keeping its name unless another is given.
export const relinked = async (
  feature: { id: string; name: string },
  ids: readonly string[],
  name = feature.name,
) =>
  ok(
    await send(
      await cookieOf("product-manager"),
      "PUT",
      `/api/features/${feature.id}`,
      { name, linked: { [onFeatures().id]: ids } },
    ),
  );

export async function startLinkedTableTests(): Promise<void> {
  test = await startTestApp();
  const cookie = await cookieOf(bothEditor);
  for (const name of ["Fictional Lead Ada", "Fictional Lead Bo"]) {
    setUp.linked.push(
      await approvedPerson(test, cookie, (id) => approve({ people: [id] }), {
        preferredName: unique(name),
      }),
    );
  }
  setUp.feature = (await addedFeature()).id;
  setUp.onPeople = await linkedColumn(cookie, "people", "features");
  setUp.person = await addedPerson(cookie, {
    [onPeople().id]: [setUp.feature],
  });
  setUp.onFeatures = await linkedColumn(cookie, "features", "people");
  setUp.onActivities = await linkedColumn(cookie, "activities", "people");
  setUp.linkingFeature = (
    await addedFeature({ linked: { [onFeatures().id]: [lead(0)] } })
  ).id;
}

export async function closeLinkedTableTests(): Promise<void> {
  await test.close();
}
