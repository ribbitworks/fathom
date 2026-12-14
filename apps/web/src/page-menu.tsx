// SPDX-License-Identifier: Apache-2.0

// A private page's ⋯, after the Export icon at its heading's right: Rename page…, Copy link,
// Copy key, the moves among Mine's pages, then Remove page… in red.

import type { PrivatePage } from "@fathom/shared";
import { Menu } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { focusSoon } from "./focus.ts";
import { useMineChanges } from "./mine-changes.tsx";
import { MoveItems } from "./move-items.tsx";
import { PanelMoreMenu } from "./panel-menu.tsx";
import { privatePagesQuery } from "./private-pages.ts";
import { CopyItems } from "./record-key.tsx";
import { actionsFor } from "./row-controls.tsx";
import { removingColour } from "./theme.ts";

const pageMenuId = "page-menu";

export function PageMenu({
  page,
}: {
  page: Pick<PrivatePage, "id" | "name" | "key">;
}) {
  const changes = useMineChanges();
  const listed = useQuery(privatePagesQuery).data ?? [];
  const place = listed.findIndex(({ id }) => id === page.id);
  // The menu's item is gone once a dialog opens over it, so focus goes back to the ⋯.
  const back = () => {
    focusSoon(pageMenuId);
  };
  return (
    <PanelMoreMenu label={actionsFor(page.name)} id={pageMenuId}>
      <Menu.Item
        onClick={() => {
          changes.rename(page, back);
        }}
      >
        Rename page…
      </Menu.Item>
      {/* A page made before keys were has none to copy. */}
      {page.key !== null && (
        <CopyItems record={{ kind: "page", code: page.key }} />
      )}
      {/* Until Mine's pages are read, the page has no place among them to move from. */}
      {place >= 0 && (
        <>
          <Menu.Divider />
          <MoveItems
            index={place}
            count={listed.length}
            keys={false}
            onMove={(to) => {
              changes.move(page, to, pageMenuId);
            }}
          />
        </>
      )}
      <Menu.Divider />
      <Menu.Item
        color={removingColour}
        onClick={() => {
          changes.remove(page, back);
        }}
      >
        Remove page…
      </Menu.Item>
    </PanelMoreMenu>
  );
}
