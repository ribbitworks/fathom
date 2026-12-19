// SPDX-License-Identifier: Apache-2.0

// The Feature teams section of a person's details, listing the teams they lead.

import { freshFor } from "./api.ts";
import type { FeatureTeam } from "@fathom/shared";
import { Anchor, Text } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ColouredName } from "./colour-swatch.tsx";
import { featureTeamsQueryOn, teamsLedBy } from "./feature-teams.ts";
import classes from "./record-details.module.css";
import { RecordSection } from "./record-details.tsx";
import { DraftedPartItem, useDraftView } from "./status-mark.tsx";
import { today } from "./today.ts";

export function PersonFeatureTeams({
  personId,
  employeeId,
  seesFeatureTeams,
  shownOn,
  read = true,
}: {
  // The day the details show, or none for today.
  shownOn?: string | undefined;
  personId: string;
  // The person's Employee ID, which keeps their details open beside the team.
  employeeId: string;
  seesFeatureTeams: boolean;
  // Unless read, the teams are taken as last read, as for someone being added, who leads none.
  read?: boolean;
}) {
  const show = useDraftView();
  const query = useQuery({
    ...featureTeamsQueryOn(shownOn),
    enabled: seesFeatureTeams && read,
    staleTime: freshFor,
  });
  if (!seesFeatureTeams) return null;
  const led = teamsLedBy(
    query.data?.teams ?? [],
    personId,
    show,
    shownOn ?? today(),
    today(),
  );
  const teamLink = (team: FeatureTeam) => (
    <ColouredName colour={team.colour}>
      <Anchor
        renderRoot={(props) => (
          <Link
            {...props}
            to="/org-chart"
            search={{
              view: "feature-teams",
              featureTeam: team.id,
              open: employeeId,
            }}
          />
        )}
      >
        {team.name}
      </Anchor>
    </ColouredName>
  );
  return (
    <RecordSection id="person-feature-teams" title="Feature teams">
      <div className={classes.row}>
        <dt className={classes.label}>Leads</dt>
        <dd className={classes.value}>
          {led.length === 0 ? (
            <Text c="dimmed">None</Text>
          ) : (
            <ul className={classes.reports}>
              {led.map(({ team, part, from }) => (
                <li key={team.id}>
                  <DraftedPartItem draft={team.draft} part={part} from={from}>
                    {teamLink(team)}
                  </DraftedPartItem>
                </li>
              ))}
            </ul>
          )}
        </dd>
      </div>
    </RecordSection>
  );
}
