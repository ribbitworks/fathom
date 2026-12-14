// SPDX-License-Identifier: Apache-2.0

// What the People page is given: what the role may do there, and the view and address it shows.

import type { ClassAccess, DecidedKind } from "@fathom/shared";
import type { LinkedColumn } from "./record-table.ts";
import type { ChangeView } from "./table-view-changes.ts";
import type { View } from "./table-view.ts";
import type { TableModeProps } from "./timeline-switch.tsx";

export type PeoplePageProps = TableModeProps & {
  // Whether the shown person's timeline is open under their details, and opening or closing it.
  timeline?: { opened: boolean; onShow: (shown: boolean) => void } | undefined;
  // An added column a link opens, whose menu the table opens with open.
  linkedColumn?: LinkedColumn | undefined;
  // The day People is shown as of, and how to choose another, for a role that sees other dates.
  // On another day only the columns named change, from that day, in a person's details, for a role
  // that may date a change then, as on the Org chart; the rest is read only.
  dates?:
    | {
        day: string | undefined;
        laterDays: boolean;
        changes: boolean;
        // The columns that change from the day, when any do.
        changing?: readonly string[];
        // Whether values change from the day too, and with them every column that changes over time.
        changesValues?: boolean;
        onDay: (day: string | undefined) => void;
      }
    | undefined;
  canEdit: boolean;
  // Whether the user may change planned hires too.
  canEditHires?: boolean;
  // The kinds of draft the user's role approves and rejects.
  approves?: readonly DecidedKind[];
  canEditColumns: boolean;
  showDates: boolean;
  // Whether the user is sent the day each person's manager is theirs from.
  showReportingSince: boolean;
  // Whether the user is sent the hiring plan: planned hires' target dates, drafts and history.
  seesHiringPlan: boolean;
  view: View;
  onView: ChangeView;
  // The saved view the view started from, and how to apply one, replacing the current address
  // rather than adding to its history when asked.
  applied: string | undefined;
  onApply: (view: View, id: string, replace?: boolean) => void;
  // The person whose details are shown beside the table, by Employee ID, and showing someone's, or
  // nobody's.
  open?: string | undefined;
  onOpen?: (employeeId: string | undefined, replace?: boolean) => void;
  // Whether the reader sees feature teams, which a person's details then list.
  seesFeatureTeams?: boolean;
  // The role's permissions and the classes people's details are kept in, which mark the columns
  // holding them and decide the classes a column may be moved to.
  access?: ClassAccess;
};
