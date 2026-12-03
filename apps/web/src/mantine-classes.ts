// SPDX-License-Identifier: Apache-2.0

// The classes of Mantine's own parts, for plain elements a table draws by the hundred, since
// Mantine's component for each takes longer to draw.

import { Table, UnstyledButton } from "@mantine/core";

const tableStyles = Table.classes as Readonly<Record<string, string>>;

// Props and styles the theme gives Table.Td or UnstyledButton don't reach these elements.
export const tableCellClass = String(tableStyles.td);
export const plainButtonClass = `mantine-focus-auto ${String(UnstyledButton.classes.root)}`;
