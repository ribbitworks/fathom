// SPDX-License-Identifier: Apache-2.0

// The jobs the Overview shows a role, by area, each task once: a starting role's own, and any other
// role's by what its permissions allow.

import {
  approvableKinds,
  changeHistoryViews,
  type ClassAccess,
  type Permission,
  type Role,
  roleSchema,
  seesView,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import {
  type HelpPages,
  type JobTag,
  type Need,
  type OverviewArea,
  overviewAreas,
  overviewJobs,
  type PlaceName,
  type TaskTag,
} from "./overview-jobs.ts";

export interface ShownTask<Where> {
  title: string;
  where: Where;
  // The role page its Help link goes to.
  help: Role;
}

export interface ShownJob<Where> extends ShownTask<Where> {
  tasks: ShownTask<Where>[];
}

export interface ShownArea<Where> {
  area: OverviewArea;
  jobs: ShownJob<Where>[];
}

export function holdsNeed(access: ClassAccess, need: Need): boolean {
  const held = (permission: Permission) =>
    access.permissions.includes(permission);
  if (need === "approve:any") {
    return approvableKinds(access.permissions).length > 0;
  }
  if (need === "view:any") return changeHistoryViews.some(held);
  if (typeof need === "string") return held(need);
  return "view" in need ? seesView(need.view, access) : need.some(held);
}

const holdsAll = (access: ClassAccess, needs: readonly Need[]) =>
  needs.every((need) => holdsNeed(access, need));

// The acting starting role's own page where it holds the heading, otherwise the first that does.
const helpFor = (pages: HelpPages, acting: string | null): Role =>
  pages.find((page) => page === acting) ?? pages[0];

const doneAt = (task: PlaceName, job: PlaceName) =>
  task.page === job.page && (job.part === undefined || task.part === job.part);

type PlacesOf<Where> = (
  access: ClassAccess,
) => (place: PlaceName) => Where | undefined;

// Where a role does a task, when its permissions allow the task and open its place.
const doneWith =
  <Where>(access: ClassAccess, placesOf: PlacesOf<Where>) =>
  (job: JobTag, task: TaskTag): Where | undefined =>
    holdsAll(access, [...job.needs, ...(task.needs ?? [])])
      ? placesOf(access)(task.place)
      : undefined;

// Whether a task is work the role is given, not only allowed. A starting role is given what its own
// Help page holds, and what a permission added to it since allows; a role with no page, everything.
function givenTo<Where>(
  access: ClassAccess,
  acting: string | null,
  placesOf: PlacesOf<Where>,
): (job: JobTag, task: TaskTag) => boolean {
  const starting = roleSchema.safeParse(acting);
  if (!starting.success) return () => true;
  const role = starting.data;
  const atStart = doneWith(
    {
      ...access,
      // The role is always one of the starting roles.
      // eslint-disable-next-line security/detect-object-injection
      permissions: withImplied(startingRoles[role].permissions),
    },
    placesOf,
  );
  return (job, task) =>
    (task.help ?? job.help).includes(role) || atStart(job, task) === undefined;
}

// The role's jobs, grouped by area in the one fixed order, each with the tasks it is given and
// holds everything for, a task shown only under the first job shown that has it. A job leads to
// its own place when the role opens it and a task shown is done there, otherwise to its first task's.
export function jobsFor<Where>(
  access: ClassAccess,
  acting: string | null,
  placesOf: PlacesOf<Where>,
  jobs: readonly JobTag[] = overviewJobs,
): ShownArea<Where>[] {
  const whereDone = doneWith(access, placesOf);
  const given = givenTo(access, acting, placesOf);
  const seen = new Set<string>();
  const shown = jobs.flatMap((job) => {
    const tasks = job.tasks.flatMap((task) => {
      const where = whereDone(job, task);
      return where === undefined || seen.has(task.title) || !given(job, task)
        ? []
        : [{ task, where }];
    });
    const [first] = tasks;
    if (first === undefined) return [];
    for (const { task } of tasks) seen.add(task.title);
    const own = placesOf(access)(job.place);
    const where =
      own !== undefined &&
      tasks.some(({ task }) => doneAt(task.place, job.place))
        ? own
        : first.where;
    return [
      {
        area: job.area,
        job: {
          title: job.title,
          where,
          help: helpFor(job.help, acting),
          tasks: tasks.map(({ task, where: taskWhere }) => ({
            title: task.title,
            where: taskWhere,
            help: helpFor(task.help ?? job.help, acting),
          })),
        },
      },
    ];
  });
  return overviewAreas.flatMap((area) => {
    const inArea = shown.filter((one) => one.area === area);
    return inArea.length === 0
      ? []
      : [{ area, jobs: inArea.map(({ job }) => job) }];
  });
}
