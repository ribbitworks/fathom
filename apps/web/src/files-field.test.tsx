// SPDX-License-Identifier: Apache-2.0

// Tests for a Files value in a record's details and New form: its files listed and downloaded, files
// added after the browser's checks, which refuse them all for one, and a file removed after asking,
// or at once in a form.

import { fileLimits } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { filesIn, filesValue } from "./file-values.ts";
import { choiceRefusal } from "./file-adding.ts";
import { FilesCell, FilesField, type FilesHolder } from "./files-field.tsx";
import type { CellValue } from "./table-view.ts";
import {
  pastedWhen,
  pasting,
  pinToday,
  screenshot,
  testTheme,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.pdf",
  type: "pdf",
  size: 2048,
} as const;
const uploaded = {
  id: "7c1e9d24-5a3b-4e8f-b2d6-91f0a4c3e5b7",
  name: "crane.png",
  type: "png",
  size: 4,
} as const;
const column = { key: "c1", label: "Attachments" };
const saved: FilesHolder = {
  kind: "feature",
  recordId: "r1",
  savesAtOnce: false,
};

function renderField({
  value = filesValue([survey]),
  holder = saved,
  editable = true,
}: {
  value?: CellValue;
  // Where the record's files are kept, or null in a New form, before it is saved.
  holder?: FilesHolder | null;
  editable?: boolean;
} = {}) {
  const onFiles = vi.fn();
  const onRefused = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MantineProvider theme={testTheme}>
        <Notifications />
        <FilesField
          id="files"
          column={column}
          value={value}
          holder={holder ?? undefined}
          onFiles={editable ? onFiles : undefined}
          onRefused={onRefused}
        />
      </MantineProvider>
    </QueryClientProvider>,
  );
  return { onFiles, onRefused };
}

const fileNamed = (name: string, size = 4) => {
  const file = new File(["%PDF"], name);
  Object.defineProperty(file, "size", { value: size });
  return file;
};

const chooser = () => screen.getByLabelText("Add files to Attachments");

const menuOf = async (name: string) => {
  await userEvent.click(
    screen.getByRole("button", { name: `Actions for ${name}` }),
  );
  return screen.findByRole("menu");
};

describe("a record's files", () => {
  it("are listed by name, or as None", () => {
    renderField({ value: [] });
    expect(screen.getByText("None")).toBeDefined();
  });

  it("download a saved file by its name, under its own name", async () => {
    const fetch = vi.fn(() => Promise.resolve(new Response("%PDF")));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = () => "blob:fictional";
        static override revokeObjectURL = () => undefined;
      },
    );
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    renderField();
    await userEvent.click(screen.getByRole("button", { name: survey.name }));
    await vi.waitFor(() => {
      expect(names).toEqual([survey.name]);
    });
    expect(fetch).toHaveBeenCalledWith(
      `/api/files/feature/r1/c1/${survey.id}`,
      {},
    );
    await userEvent.click(
      within(await menuOf(survey.name)).getByRole("menuitem", {
        name: "Download",
      }),
    );
    await vi.waitFor(() => {
      expect(names).toHaveLength(2);
    });
  });

  it("mark a file busy while it downloads, taking no second download meanwhile", async () => {
    // Given a file whose download the server has yet to answer
    let answer: (response: Response) => void = () => undefined;
    const fetch = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          answer = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );
    renderField();
    const name = screen.getByRole("button", { name: survey.name });
    await userEvent.click(name);

    // When it is chosen again while it waits
    await userEvent.click(name);

    // Then it shows it is busy, and is read once, until the download ends
    expect(name.getAttribute("aria-busy")).toBe("true");
    expect(screen.getByRole("status", { name: "Downloading" })).toBeDefined();
    expect(fetch).toHaveBeenCalledOnce();
    answer(new Response("%PDF"));
    await vi.waitFor(() => {
      expect(name.hasAttribute("aria-busy")).toBe(false);
    });
    expect(screen.queryByRole("status", { name: "Downloading" })).toBeNull();
  });

  it("say so in a notification when a file can't be read", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          Response.json(
            { worded: true, error: "This file has been deleted" },
            { status: 404 },
          ),
        ),
      ),
    );
    renderField();
    await userEvent.click(screen.getByRole("button", { name: survey.name }));
    expect(await screen.findByText("This file has been deleted")).toBeDefined();
  });

  it("name the file that couldn't be read when the server gives no reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Offline"))),
    );
    renderField();
    await userEvent.click(screen.getByRole("button", { name: survey.name }));
    expect(
      await screen.findByText(`${survey.name} couldn't be opened. Try again.`),
    ).toBeDefined();
  });

  it("are only read, with no Add files or Remove file…, by one who may not change them", async () => {
    renderField({ editable: false });
    expect(screen.queryByRole("button", { name: "Add files" })).toBeNull();
    const menu = await menuOf(survey.name);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map(({ textContent }) => textContent),
    ).toEqual(["Download"]);
  });
});

describe("adding files", () => {
  it("uploads each file chosen, then saves them first, the last chosen as the newest", async () => {
    const fetch = vi.fn((_path: string, init: RequestInit) =>
      Promise.resolve(
        Response.json(
          (init.body as File).name === "plan.pdf"
            ? {
                ...uploaded,
                id: survey.id.replace("0b5f", "1b5f"),
                name: "plan.pdf",
                type: "pdf",
              }
            : uploaded,
          { status: 201 },
        ),
      ),
    );
    vi.stubGlobal("fetch", fetch);
    const { onFiles, onRefused } = renderField();
    await userEvent.upload(chooser(), [
      fileNamed("plan.pdf"),
      fileNamed("crane.png"),
    ]);
    await vi.waitFor(() => {
      expect(onFiles).toHaveBeenCalledTimes(1);
    });
    const [value, how] = onFiles.mock.calls[0] as [CellValue, string];
    expect(filesIn(value).map(({ name }) => name)).toEqual([
      "crane.png",
      "plan.pdf",
      survey.name,
    ]);
    expect(how).toBe("added");
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(onRefused).not.toHaveBeenCalled();
  });

  it("adds none when one chosen is refused, naming it", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { onFiles, onRefused } = renderField();
    await userEvent.upload(chooser(), [
      fileNamed("plan.pdf"),
      fileNamed("site-photos.pdf", fileLimits.bytes + 1),
    ]);
    expect(onRefused).toHaveBeenCalledWith(
      "Choose a file up to 10 MB for Attachments, not site-photos.pdf",
    );
    expect(fetch).not.toHaveBeenCalled();
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("adds none when the server refuses one, naming why", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          Response.json(
            { worded: true, error: "Too many files added today" },
            { status: 409 },
          ),
        ),
      ),
    );
    const { onFiles, onRefused } = renderField();
    await userEvent.upload(chooser(), [fileNamed("plan.pdf")]);
    await vi.waitFor(() => {
      expect(onRefused).toHaveBeenCalledWith("Too many files added today");
    });
    expect(onFiles).not.toHaveBeenCalled();
  });

  it.each([
    [
      "Too many files added today",
      "Too many files added today. No file was added.",
    ],
    ["There is no such column.", "There is no such column. No file was added."],
  ])(
    "says no file was added when the server refuses one of several: %s",
    async (error, said) => {
      vi.stubGlobal(
        "fetch",
        vi.fn((_path: string, init: RequestInit) =>
          Promise.resolve(
            (init.body as File).name === "crane.png"
              ? Response.json({ error, worded: true }, { status: 409 })
              : Response.json(uploaded, { status: 201 }),
          ),
        ),
      );
      const { onFiles, onRefused } = renderField();
      await userEvent.upload(chooser(), [
        fileNamed("plan.pdf"),
        fileNamed("crane.png"),
      ]);
      await vi.waitFor(() => {
        expect(onRefused).toHaveBeenCalledWith(said);
      });
      expect(onFiles).not.toHaveBeenCalled();
    },
  );

  it("names the file that couldn't be sent when the server gives no reason", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Offline"))),
    );
    const { onRefused } = renderField();
    await userEvent.upload(chooser(), [fileNamed("plan.pdf")]);
    await vi.waitFor(() => {
      expect(onRefused).toHaveBeenCalledWith(
        "plan.pdf couldn't be added. Try again.",
      );
    });
  });

  it("says none was added when one of several couldn't be sent", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_path: string, init: RequestInit) =>
        (init.body as File).name === "crane.png"
          ? Promise.reject(new TypeError("Offline"))
          : Promise.resolve(Response.json(uploaded, { status: 201 })),
      ),
    );
    const { onFiles, onRefused } = renderField();
    await userEvent.upload(chooser(), [
      fileNamed("plan.pdf"),
      fileNamed("crane.png"),
    ]);
    await vi.waitFor(() => {
      expect(onRefused).toHaveBeenCalledWith(
        "crane.png couldn't be sent, so no file was added. Try again.",
      );
    });
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("holds back removing a file until an upload under way is saved", async () => {
    let send: (answer: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            send = resolve;
          }),
      ),
    );
    const { onFiles } = renderField();
    await userEvent.upload(chooser(), [fileNamed("plan.pdf")]);
    const remove = within(await menuOf(survey.name)).getByRole("menuitem", {
      name: "Remove file…",
    });
    expect(remove.hasAttribute("data-disabled")).toBe(true);
    await userEvent.keyboard("{Escape}");
    send(Response.json(uploaded, { status: 201 }));
    await vi.waitFor(() => {
      expect(onFiles).toHaveBeenCalledTimes(1);
    });
    expect(
      within(await menuOf(survey.name))
        .getByRole("menuitem", { name: "Remove file…" })
        .hasAttribute("data-disabled"),
    ).toBe(false);
  });
});

describe("files added to a record's", () => {
  it("are saved beside the files it holds once they are sent, not those it held", async () => {
    let send: (answer: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            send = resolve;
          }),
      ),
    );
    const onFiles = vi.fn();
    const field = (value: CellValue) => (
      <QueryClientProvider client={new QueryClient()}>
        <MantineProvider theme={testTheme}>
          <FilesField
            id="files"
            column={column}
            value={value}
            holder={saved}
            onFiles={onFiles}
            onRefused={vi.fn()}
          />
        </MantineProvider>
      </QueryClientProvider>
    );
    const { rerender } = render(field(filesValue([survey])));
    await userEvent.upload(chooser(), [fileNamed("plan.pdf")]);
    const since = { ...survey, id: "6f2d0c1e-8b4a-4c3d-9e5f-7a1b2c3d4e5f" };
    rerender(field(filesValue([since, survey])));
    send(Response.json(uploaded, { status: 201 }));
    await vi.waitFor(() => {
      expect(onFiles).toHaveBeenCalledWith(
        filesValue([uploaded, since, survey]),
        "added",
      );
    });
  });
});

describe("pasting into a record's files", () => {
  it("adds a pasted screenshot, named by when it was pasted, and a pasted file or image under its own name", async () => {
    pinToday();
    const names: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((_path: string, init: RequestInit) => {
        names.push((init.body as File).name);
        return Promise.resolve(Response.json(uploaded, { status: 201 }));
      }),
    );
    const { onFiles } = renderField();
    fireEvent.paste(screen.getByRole("button", { name: "Add files" }), {
      ...pasting([
        screenshot(),
        fileNamed("plan.pdf"),
        new File(["png"], "crane.png", { type: "image/png" }),
      ]),
    });
    await vi.waitFor(() => {
      expect(onFiles).toHaveBeenCalledTimes(1);
    });
    expect(names).toEqual([
      `Screenshot ${pastedWhen}.png`,
      "plan.pdf",
      "crane.png",
    ]);
  });

  it("takes no paste while files are being added", async () => {
    const fetch = vi.fn(() => new Promise<Response>(() => undefined));
    vi.stubGlobal("fetch", fetch);
    renderField();
    await userEvent.upload(chooser(), [fileNamed("plan.pdf")]);
    fireEvent.paste(chooser(), pasting([screenshot()]));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("leaves pasted text alone", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    renderField();
    expect(
      fireEvent.paste(
        screen.getByRole("button", { name: "Add files" }),
        pasting("site-survey.pdf"),
      ),
    ).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("takes nothing pasted by one who may only read them", () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    renderField({ editable: false });
    expect(
      fireEvent.paste(
        screen.getByRole("button", { name: survey.name }),
        pasting([screenshot()]),
      ),
    ).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("where focus goes to a record's files", () => {
  it("is the first file for one who may only read them", () => {
    renderField({ editable: false });
    expect(screen.getByRole("button", { name: survey.name }).id).toBe("files");
  });
});

describe("the name of a file shown in a preview", () => {
  it("watches no panel's size where it sits in none", () => {
    const observed: unknown[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe(target: unknown) {
          observed.push(target);
        }
        disconnect() {}
      },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MantineProvider theme={testTheme}>
          <FilesField
            id="files"
            column={column}
            value={filesValue([uploaded])}
            holder={saved}
            onFiles={undefined}
            onRefused={vi.fn()}
            previews={{ open: vi.fn(), shown: uploaded.id }}
          />
        </MantineProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("button", { name: uploaded.name })).toBeDefined();
    expect(observed).toEqual([]);
  });
});

describe("a Files cell", () => {
  it("names every file in its tip", () => {
    render(<FilesCell value={filesValue([survey, uploaded])} />);
    expect(
      screen.getByText(`${survey.name}, ${uploaded.name}`).dataset.tip,
    ).toBe(`${survey.name}\n${uploaded.name}`);
  });

  it("has no tip while empty", () => {
    const { container } = render(<FilesCell value={[]} />);
    expect(container.querySelector("[data-tip]")).toBeNull();
  });
});

describe("the browser's checks of files chosen", () => {
  it("refuse more than a cell holds, beside those already there", () => {
    const held = Array.from({ length: fileLimits.perCell - 1 }, () => survey);
    expect(
      choiceRefusal("Attachments", held, [
        fileNamed("a.pdf"),
        fileNamed("b.pdf"),
      ]),
    ).toBe("Attachments takes up to 10 files");
    expect(
      choiceRefusal("Attachments", held, [fileNamed("a.pdf")]),
    ).toBeUndefined();
  });

  it("refuse a type a Files column doesn't take", () => {
    expect(choiceRefusal("Attachments", [], [fileNamed("tool.exe")])).toBe(
      "Choose an image, PDF or document for Attachments, not tool.exe",
    );
  });
});

describe("removing a file", () => {
  it("asks first, naming it and that it can't be brought back once approved, with Cancel keeping it", async () => {
    const { onFiles } = renderField();
    await userEvent.click(
      within(await menuOf(survey.name)).getByRole("menuitem", {
        name: "Remove file…",
      }),
    );
    const question = await screen.findByRole("dialog", {
      name: `Remove ${survey.name}?`,
    });
    expect(
      within(question).getByText("Once approved, the file can't be restored."),
    ).toBeDefined();
    const cancel = within(question).getByRole("button", { name: "Cancel" });
    expect(document.activeElement).toBe(cancel);
    await userEvent.click(cancel);
    expect(onFiles).not.toHaveBeenCalled();
  });

  it("takes it out once Remove is chosen", async () => {
    const { onFiles } = renderField({
      value: filesValue([uploaded, survey]),
      holder: { ...saved, savesAtOnce: true },
    });
    await userEvent.click(
      within(await menuOf(survey.name)).getByRole("menuitem", {
        name: "Remove file…",
      }),
    );
    const question = await screen.findByRole("dialog");
    expect(
      within(question).getByText("The file can't be restored."),
    ).toBeDefined();
    await userEvent.click(
      within(question).getByRole("button", { name: "Remove" }),
    );
    const [value, how] = onFiles.mock.calls[0] as [CellValue, string];
    expect(filesIn(value)).toEqual([uploaded]);
    expect(how).toBe("removed");
  });

  it("takes out a file not yet saved, in a New form, at once, its name not a link", async () => {
    const { onFiles } = renderField({ holder: null });
    expect(screen.queryByRole("button", { name: survey.name })).toBeNull();
    const menu = await menuOf(survey.name);
    expect(
      within(menu)
        .getAllByRole("menuitem")
        .map(({ textContent }) => textContent),
    ).toEqual(["Remove file"]);
    await userEvent.click(within(menu).getByRole("menuitem"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(filesIn((onFiles.mock.calls[0] as [CellValue])[0])).toEqual([]);
  });
});
