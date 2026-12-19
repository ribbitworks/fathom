// SPDX-License-Identifier: Apache-2.0

// New page under Mine: the dialog that makes a private page from its name and columns.

import {
  builtInHeadingTaken,
  type FieldType,
  type ListedPrivatePage,
  fieldTypeSchema,
  isCalculatedType,
  type LinkedTable,
  linkedTableSchema,
  type ClassAccess,
  personLengths,
  pageNameField,
  privatePageLengths,
  rowNamingTypes,
  sameName,
} from "@fathom/shared";
import {
  ActionIcon,
  Button,
  Checkbox,
  Group,
  Select,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  type KeyboardEvent as ReactKeyboardEvent,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { ApiError } from "./api.ts";
import { Problem } from "./named-words.tsx";
import {
  tablesOffered,
  linkableTables,
  typesOffered,
} from "./column-dialog.tsx";
import { Count } from "./counted-input.tsx";
import {
  useEscapeLeaves,
  newRecordQuestion,
  useDiscardQuestion,
} from "./discard-question.tsx";
import { focusRefusedSoon, focusSoon, holdKeys } from "./focus.ts";
import { Icon } from "./icons.tsx";
import { listsQuery, liveLists, nameProblem, nameTaken } from "./lists.ts";
import {
  makePrivatePage,
  pageNameProblem,
  privatePageQuery,
  privatePagesQuery,
} from "./private-pages.ts";
import { wholeList } from "./theme.ts";
import { AppDialog } from "./dialog-actions.tsx";

const conflict = 409;

// A column as typed in the Columns step, by a key of its own so its row keeps its place.
interface TypedColumn {
  key: string;
  name: string;
  type: FieldType;
  listId: string | null;
  // For a Record column: the table it links to, and whether it takes several records.
  linkedTable?: LinkedTable | undefined;
  multiple?: boolean;
}

type Step = "name" | "columns";

const firstColumnName = "Name";

const namingTypes = typesOffered.filter(({ value }) =>
  rowNamingTypes.includes(value),
);

// A Duration column needs a unit, which a page's columns don't offer yet, and a new page has no
// Record column for a lookup to follow.
const pageTypes = typesOffered.filter(
  ({ value }) =>
    value !== "duration" && value !== "lookup" && !isCalculatedType(value),
);

const isTyped = (column: TypedColumn) => column.name.trim() !== "";

// What is wrong with a column typed in, beside those before it, if anything: its name, or its list.
export function columnProblems(
  columns: readonly TypedColumn[],
): { name?: string; list?: string }[] {
  return columns.map((column, index) => {
    const taken =
      builtInHeadingTaken("private", column.name) ||
      columns
        .slice(0, index)
        .some((other) => isTyped(other) && sameName(other.name, column.name));
    const name = nameProblem(
      column.name,
      personLengths.column,
      taken,
      nameTaken("column"),
    );
    const list =
      column.type === "choice" && column.listId === null
        ? "List needed"
        : undefined;
    return {
      ...(name === undefined ? {} : { name }),
      ...(list === undefined ? {} : { list }),
    };
  });
}

// The columns asked for, leaving out the empty row at the end, each new column General.
export const columnRequests = (columns: readonly TypedColumn[]) =>
  columns
    .filter((column, index) => index === 0 || isTyped(column))
    .map(({ name, type, listId, linkedTable, multiple }) =>
      type === "choice"
        ? { name, type, listId: listId ?? undefined }
        : {
            name,
            type,
            visibility: "general" as const,
            ...(type === "record" ? { linkedTable, multiple } : {}),
          },
    );

export function NewPageDialog({
  opened,
  pages,
  access,
  onClose,
}: {
  opened: boolean;
  // The maker's pages, whose names a new page can't take.
  pages: readonly ListedPrivatePage[];
  // The role's access, which decides the tables a Record column may link to.
  access: ClassAccess;
  onClose: () => void;
}) {
  const question = useDiscardQuestion();
  const [typed, setTyped] = useState(false);
  const [busy, setBusy] = useState(false);
  // Made afresh each time it opens, so nothing typed before is kept.
  const [opening, setOpening] = useState(0);
  const close = () => {
    setOpening((count) => count + 1);
    onClose();
  };
  const leave = () => {
    question.ask(typed ? newRecordQuestion("page") : undefined, close);
  };
  const onEscape = useEscapeLeaves({
    leave,
    busy,
    opened: opened && !question.asking,
  });
  return (
    <>
      <AppDialog
        opened={opened}
        // One width for both steps, room for each column's type and list.
        size="lg"
        // Focus goes to the new page's first row once made, rather than back to New page.
        returnFocus={false}
        title="New page"
        closeOnEscape={false}
        onKeyDown={onEscape}
        busy={busy}
        onClose={leave}
      >
        <NewPageSteps
          key={opening}
          onTyped={setTyped}
          onBusy={setBusy}
          pages={pages}
          access={access}
          onCancel={leave}
          onMade={close}
        />
      </AppDialog>
      {question.dialog}
    </>
  );
}

function NewPageSteps({
  pages,
  access,
  onTyped,
  onBusy,
  onCancel,
  onMade,
}: {
  pages: readonly ListedPrivatePage[];
  access: ClassAccess;
  onTyped: (typed: boolean) => void;
  onBusy: (busy: boolean) => void;
  onCancel: () => void;
  onMade: () => void;
}) {
  const ids = useId();
  const form = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [step, setStep] = useState<Step>("name");
  const [nextKey, setNextKey] = useState(1);
  const [columns, setColumns] = useState<TypedColumn[]>([
    {
      key: "0",
      name: firstColumnName,
      type: "text",
      listId: null,
    },
  ]);
  const [tried, setTried] = useState({ name: false, columns: false });
  const [sentName, setSentName] = useState("");
  const lists = useQuery(listsQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const making = useMutation({
    mutationFn: makePrivatePage,
    // What is typed from Add page on is held for the new page's first row.
    onMutate: () => {
      onBusy(true);
      return holdKeys();
    },
    onSettled: () => {
      onBusy(false);
    },
    onSuccess: async ({ page }, _request, held) => {
      // The new page's empty row, ready for its first row to be typed, takes what was typed.
      held.giveTo(`cell-new-0-${String(page.firstFieldId)}`);
      await queryClient.invalidateQueries({
        queryKey: privatePagesQuery.queryKey,
      });
      // Kept as read, so the page draws at once and its empty row takes focus.
      queryClient.setQueryData(privatePageQuery(page.id).queryKey, page);
      onMade();
      await navigate({ to: "/mine/$pageId", params: { pageId: page.id } });
    },
    onError: (error, _request, held) => {
      held?.stop();
      if (refusedAsTaken(error)) {
        setStep("name");
        focusSoon(`${ids}-name`);
      } else {
        focusRefusedSoon(form.current as HTMLFormElement);
      }
    },
  });
  const refusedAsTaken = (error: Error | null) =>
    error instanceof ApiError &&
    error.status === conflict &&
    error.field === pageNameField;
  const nameRefusal = pageNameProblem(
    name,
    pages,
    undefined,
    refusedAsTaken(making.error) && sameName(sentName, name),
  );
  // The empty row at the end, where a new column is typed; typing in it adds another under it.
  const shown: TypedColumn[] = [
    ...columns,
    { key: String(nextKey), name: "", type: "text", listId: null },
  ];
  const problems = columnProblems(shown.slice(0, -1));
  const tables = linkableTables(access);
  // Its heading shows only while a column draws on a list or links to a table.
  const asked = [
    ...(shown.some(({ type }) => type === "choice") ? ["List"] : []),
    ...(shown.some(({ type }) => type === "record") ? ["Table"] : []),
  ];
  const offeredLists = liveLists(lists.data ?? [])
    .filter((list) => !list.retired)
    .map(({ id, name: listName }) => ({ value: id, label: listName }));

  const typedAny =
    name !== "" ||
    columns.some(
      (column, index) => index > 0 || column.name !== firstColumnName,
    );
  useEffect(() => {
    onTyped(typedAny);
  }, [typedAny, onTyped]);
  const changeColumn = (index: number, change: Partial<TypedColumn>) => {
    const next = shown.map((one, at) =>
      at === index ? { ...one, ...change } : one,
    );
    const kept = index === columns.length ? next : next.slice(0, -1);
    if (index === columns.length) setNextKey((key) => key + 1);
    setColumns(kept);
  };
  const removeColumn = (index: number) => {
    const kept = columns.filter((_, at) => at !== index);
    setColumns(kept);
    // The next column, or the empty row, takes its place, and focus.
    focusSoon(nameFieldOf(index));
  };
  const nameFieldOf = (index: number) => `${ids}-column-${String(index)}`;
  // Enter in a column's name goes on to the next row's, as in a table.
  const nextRowOnEnter = (index: number) => (event: ReactKeyboardEvent) => {
    if (event.key !== "Enter" || index >= columns.length) return;
    event.preventDefault();
    focusSoon(nameFieldOf(index + 1));
  };

  const goToColumns = () => {
    setTried((was) => ({ ...was, name: true }));
    if (nameRefusal !== undefined) {
      focusSoon(`${ids}-name`);
      return;
    }
    setStep("columns");
    focusSoon(nameFieldOf(columns.length));
  };
  const makePage = () => {
    setTried({ name: true, columns: true });
    const [wrong] = problems.flatMap((problem, index) => [
      ...(problem.name === undefined ? [] : [nameFieldOf(index)]),
      ...(problem.list === undefined ? [] : [`${nameFieldOf(index)}-list`]),
    ]);
    if (wrong !== undefined) {
      focusSoon(wrong);
      return;
    }
    setSentName(name);
    making.mutate({ name, columns: columnRequests(columns) });
  };

  return (
    <form
      ref={form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (step === "name") goToColumns();
        else makePage();
      }}
    >
      <Stack gap="md">
        {step === "name" ? (
          <TextInput
            id={`${ids}-name`}
            label="Name"
            data-autofocus
            value={name}
            error={tried.name || name !== "" ? nameRefusal : undefined}
            rightSection={
              <Count
                length={name.trim().length}
                maximum={privatePageLengths.name}
              />
            }
            rightSectionWidth={56}
            onChange={(event) => {
              setName(event.currentTarget.value);
            }}
          />
        ) : (
          <Table
            layout="fixed"
            withRowBorders={false}
            verticalSpacing={4}
            // Its cells' room at each side is taken back, so the fields line up with the dialog's.
            mx="calc(var(--table-horizontal-spacing) * -1)"
          >
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Name</Table.Th>
                <Table.Th>Type</Table.Th>
                {asked.length > 0 && <Table.Th>{asked.join(" or ")}</Table.Th>}
                <Table.Th w={40} aria-label="Remove" />
              </Table.Tr>
            </Table.Thead>
            {/* A row's boxes line up, whatever shows under one of them. */}
            <Table.Tbody style={{ verticalAlign: "top" }}>
              {shown.map((column, index) => {
                const problem = tried.columns ? problems.at(index) : undefined;
                const last = index === columns.length;
                return (
                  <Table.Tr key={column.key}>
                    <Table.Td>
                      <TextInput
                        id={nameFieldOf(index)}
                        aria-label={last ? "New column name" : "Column name"}
                        value={column.name}
                        error={problem?.name}
                        onChange={(event) => {
                          changeColumn(index, {
                            name: event.currentTarget.value,
                          });
                        }}
                        onKeyDown={nextRowOnEnter(index)}
                      />
                    </Table.Td>
                    <Table.Td>
                      <Select
                        {...wholeList}
                        aria-label="Type"
                        data={
                          index === 0
                            ? namingTypes
                            : pageTypes.filter(
                                ({ value }) =>
                                  value !== "record" || tables.length > 0,
                              )
                        }
                        value={column.type}
                        allowDeselect={false}
                        onChange={(value) => {
                          const type = fieldTypeSchema.parse(value);
                          changeColumn(index, {
                            type,
                            linkedTable:
                              type === "record" ? tables[0] : undefined,
                            multiple: false,
                          });
                        }}
                      />
                    </Table.Td>
                    {asked.length > 0 && (
                      <Table.Td>
                        {column.linkedTable !== undefined && (
                          // Clear of the list open under the box, which starts 8px below it.
                          <Stack gap="xs">
                            <Select
                              {...wholeList}
                              aria-label="Table"
                              data={tablesOffered(tables)}
                              value={column.linkedTable}
                              allowDeselect={false}
                              onChange={(value) => {
                                changeColumn(index, {
                                  linkedTable: linkedTableSchema.parse(value),
                                });
                              }}
                            />
                            <Checkbox
                              label="Several records"
                              checked={column.multiple === true}
                              onKeyDown={nextRowOnEnter(index)}
                              onChange={(event) => {
                                changeColumn(index, {
                                  multiple: event.currentTarget.checked,
                                });
                              }}
                            />
                          </Stack>
                        )}
                        {column.type === "choice" && (
                          <Select
                            {...wholeList}
                            id={`${nameFieldOf(index)}-list`}
                            aria-label="List"
                            data={offeredLists}
                            value={column.listId}
                            error={problem?.list}
                            onChange={(value) => {
                              changeColumn(index, { listId: value });
                            }}
                          />
                        )}
                      </Table.Td>
                    )}
                    <Table.Td>
                      {index > 0 && !last && (
                        <ActionIcon
                          variant="subtle"
                          color="gray"
                          // As tall as the boxes it's beside.
                          size="input-sm"
                          aria-label={`Remove ${column.name}`}
                          onClick={() => {
                            removeColumn(index);
                          }}
                        >
                          <Icon name="close" />
                        </ActionIcon>
                      )}
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        )}
        {making.error && !refusedAsTaken(making.error) && (
          <Text fz="sm" c="red" role="alert">
            <Problem
              error={making.error}
              fallback="Fathom could not make the page. Try again in a moment."
            />
          </Text>
        )}
        <Group gap="xs" mt="xs">
          {step === "columns" && (
            <Button
              variant="default"
              disabled={making.isPending}
              onClick={() => {
                setStep("name");
                focusSoon(`${ids}-name`);
              }}
            >
              Back
            </Button>
          )}
          <Group gap="xs" ml="auto">
            <Button
              variant="default"
              disabled={making.isPending}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button type="submit" loading={making.isPending}>
              {step === "name" ? "Next" : "Add page"}
            </Button>
          </Group>
        </Group>
      </Stack>
    </form>
  );
}
