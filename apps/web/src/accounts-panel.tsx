// SPDX-License-Identifier: Apache-2.0

// An account's details beside the Accounts table.

import type { AccountRow } from "./accounts-table.tsx";
import { focusSoon } from "./focus.ts";
import type { Column } from "./record-table.ts";
import { LiveRecordPanel, PanelButtons } from "./record-details.tsx";
import { FactBox } from "./status-mark.tsx";
import { ReasonedButton } from "./turned-off.tsx";
import { removingColour } from "./theme.ts";

export const accountPanelId = "account-panel";

// Something that can be done to an account, in its dialog, putting focus back where it opened from.
export interface AccountAction {
  key: string;
  label: string;
  act: (focusBack?: () => void) => void;
  // Why it is turned off, such as deactivating the last account able to manage accounts.
  reason?: string | undefined;
  takesAway?: boolean;
}

export function AccountPanel({
  row,
  columns,
  own,
  actions,
  narrow,
  onClose,
}: {
  row: AccountRow;
  columns: readonly Column<AccountRow, never>[];
  own: boolean;
  // What can be done to the account, for those who may manage accounts.
  actions: readonly AccountAction[] | undefined;
  narrow: boolean;
  onClose: () => void;
}) {
  return (
    <LiveRecordPanel
      id={accountPanelId}
      record={row}
      columns={columns}
      recordKey={{ kind: "account", keyNumber: row.account.keyNumber }}
      facts={own && <FactBox>This account</FactBox>}
      narrow={narrow}
      onClose={onClose}
    >
      {actions !== undefined && (
        <PanelButtons>
          {actions.map(({ key, label, act, reason, takesAway = false }) => {
            const id = `${accountPanelId}-${key}`;
            return (
              <ReasonedButton
                key={key}
                id={id}
                reason={reason}
                {...(takesAway
                  ? { variant: "outline", color: removingColour }
                  : { variant: "default" })}
                onClick={() => {
                  act(() => {
                    focusSoon(id);
                  });
                }}
              >
                {label}
              </ReasonedButton>
            );
          })}
        </PanelButtons>
      )}
    </LiveRecordPanel>
  );
}
