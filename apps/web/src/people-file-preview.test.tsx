// SPDX-License-Identifier: Apache-2.0

// Tests for an image's preview, opened from a person's details on People beside them, as a note
// opens: drawn from the file's download address, downloaded from its foot, maximized, closed by Esc,
// kept in the address, and never opened for an address naming a file the person doesn't hold, nor
// for a file that is neither an image nor a PDF.

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  columnEditor,
  peopleHolding,
  personWith,
} from "./test-people-columns.tsx";
import { panelFrame } from "./side-panel.tsx";
import { openAt, s1, savedAs, u1 } from "./test-people-page.tsx";
import { background, onNarrowScreen, positions } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const documents = {
  id: "f1",
  keyNumber: 1,
  name: "Documents",
  type: "files",
  listId: null,
  visibility: "general",
  multiple: true,
  required: false,
};
const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.csv",
  type: "csv",
  size: 2048,
};
const photo = {
  id: "7c1e9d24-5a3b-4e8f-b2d6-91f0a4c3e5b7",
  name: "crane.png",
  type: "png",
  size: 4,
};
const photoAddress = `/api/files/person/p1/f1/${photo.id}`;
const notes = { ...background, id: "f2", keyNumber: 2 };

// People, with Avery's files as last saved, so a removal shows once the page reads them again.
function open(at = "/people?open=p1") {
  let held = [photo, survey];
  return openAt(at, {
    "GET /api/session": columnEditor,
    "GET /api/people": () =>
      peopleHolding(
        [
          {
            ...personWith("p1", "Avery Fictional", "files", { f1: held }),
            notes: { f2: "Joined in spring." },
          },
          personWith("p2", "Blake Fictional", "files", { f1: [] }),
        ],
        [documents, notes],
      )(),
    "GET /api/lists": () => Response.json({ lists: [positions] }),
    "PATCH /api/people/p1": (init) => {
      const { files } = JSON.parse(init?.body as string) as {
        files?: { f1: string[] };
      };
      if (files !== undefined) {
        held = held.filter(({ id }) => files.f1.includes(id));
      }
      return savedAs()();
    },
    [`GET ${photoAddress}`]: () => new Response("png"),
    [`GET /api/files/person/p1/f1/${survey.id}`]: () =>
      new Response("room,area"),
  });
}

const details = () => screen.findByRole("region", { name: "Avery Fictional" });
const preview = () => screen.findByRole("region", { name: photo.name });
const noPreview = () => {
  expect(screen.queryByRole("region", { name: photo.name })).toBeNull();
};
const fileIn = (history: { location: { search: string } }) =>
  new URLSearchParams(history.location.search).get("file");

// Saves a download as the browser would, giving the names saved.
function downloads(): string[] {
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
  return names;
}

async function openPreview() {
  const opened = await open();
  await userEvent.click(
    await within(await details()).findByRole("button", { name: photo.name }),
  );
  return { ...opened, panel: await preview() };
}

describe("an image's preview", () => {
  it("opens beside the details, titled by the file's name, with focus on its title", async () => {
    const { panel } = await openPreview();
    expect(await details()).toBeDefined();
    const title = within(panel).getByRole("heading", { name: photo.name });
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });
  });

  it("draws the image from its download address, named by the file's name", async () => {
    const { panel } = await openPreview();
    const image = within(panel).getByRole("img", { name: photo.name });
    expect(image.getAttribute("src")).toBe(photoAddress);
  });

  it("downloads the file from Download at its foot", async () => {
    const names = downloads();
    const { panel } = await openPreview();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Download" }),
    );
    await waitFor(() => {
      expect(names).toEqual([photo.name]);
    });
  });

  it("shares a download under way with the image's ⋯, starting no second one", async () => {
    // Given the image downloading from Download at its preview's foot, not yet answered
    let answer: () => void = () => undefined;
    const names = downloads();
    const { fetch } = await openAt("/people?open=p1", {
      "GET /api/session": columnEditor,
      "GET /api/people": peopleHolding(
        [personWith("p1", "Avery Fictional", "files", { f1: [photo] })],
        [documents],
      ),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      [`GET ${photoAddress}`]: () =>
        new Promise<Response>((resolve) => {
          answer = () => {
            resolve(new Response("png"));
          };
        }),
    });
    await userEvent.click(
      await within(await details()).findByRole("button", { name: photo.name }),
    );
    const panel = await preview();
    const download = within(panel).getByRole("button", { name: "Download" });
    await userEvent.click(download);

    // When Download is chosen from the image's ⋯ in the details meanwhile
    await userEvent.click(
      within(await details()).getByRole("button", {
        name: `Actions for ${photo.name}`,
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Download" }),
    );

    // Then the details show the image busy too, and it is read and saved once
    expect(
      within(await details()).getByRole("status", { name: "Downloading" }),
    ).toBeDefined();
    answer();
    await waitFor(() => {
      expect(names).toEqual([photo.name]);
    });
    expect(
      fetch.mock.calls.filter(([url]) => url === photoAddress),
    ).toHaveLength(1);
  });

  it("fits the whole picture by its shape once it loads", async () => {
    const { panel } = await openPreview();
    const image = within(panel).getByRole("img", { name: photo.name });
    Object.defineProperties(image, {
      naturalWidth: { value: 480 },
      naturalHeight: { value: 240 },
    });
    fireEvent.load(image);
    await waitFor(() => {
      expect(image.style.getPropertyValue("--picture-ratio")).toBe("2");
    });
  });

  it("keeps the name that opened it in view as the details change size", async () => {
    // Each observer still watching a panel's frame, told it changed size with the entries and the
    // observer a browser gives, since some observers, such as Mantine's, read the entries.
    const watching = new Set<{ resize: () => void }>();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        private readonly changed: ResizeObserverCallback;
        private readonly targets: Element[] = [];
        constructor(changed: ResizeObserverCallback) {
          this.changed = changed;
        }
        observe(target: Element) {
          if (!target.matches(panelFrame)) return;
          this.targets.push(target);
          watching.add(this);
        }
        unobserve() {}
        disconnect() {
          watching.delete(this);
        }
        resize() {
          this.changed(
            this.targets.map(
              (target) =>
                ({
                  target,
                  contentRect: target.getBoundingClientRect(),
                }) as ResizeObserverEntry,
            ),
            this,
          );
        }
      },
    );
    const scrolled: Element[] = [];
    vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(function (
      this: Element,
    ) {
      scrolled.push(this);
    });
    await openPreview();
    await waitFor(() => {
      for (const observer of watching) observer.resize();
      expect(scrolled).toContain(
        within(
          screen.getByRole("region", { name: "Avery Fictional" }),
        ).getByRole("button", { name: photo.name }),
      );
    });
  });

  it("offers Maximize, then Restore", async () => {
    const { panel } = await openPreview();
    await userEvent.click(
      within(panel).getByRole("button", { name: `Maximize ${photo.name}` }),
    );
    expect(
      within(panel).getByRole("button", { name: `Restore ${photo.name}` }),
    ).toBeDefined();
  });

  it("closes on Esc, with focus back on the file's name", async () => {
    const { history } = await openPreview();
    await waitFor(() => {
      expect(fileIn(history)).toBe(`${photo.id}.p1`);
    });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      noPreview();
    });
    expect(await details()).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(
          screen.getByRole("region", { name: "Avery Fictional" }),
        ).getByRole("button", { name: photo.name }),
      );
    });
    expect(fileIn(history)).toBeNull();
  });

  it("closes once its image is removed, taken out of the address, with focus on Add files", async () => {
    const { history } = await openPreview();
    await waitFor(() => {
      expect(fileIn(history)).toBe(`${photo.id}.p1`);
    });
    await userEvent.click(
      within(await details()).getByRole("button", {
        name: `Actions for ${photo.name}`,
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove file…" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: `Remove ${photo.name}?` }),
      ).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => {
      noPreview();
    });
    expect(fileIn(history)).toBeNull();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(
          screen.getByRole("region", { name: "Avery Fictional" }),
        ).getByRole("button", { name: "Add files" }),
      );
    });
  });

  it("closes once Undo takes back the image it shows", async () => {
    const dock = {
      id: "3d0c5a7e-1b2f-4c6d-8e9a-0f1b2c3d4e5f",
      name: "dock.png",
      type: "png",
      size: 4,
    };
    let held: object[] = [survey];
    const { history } = await openAt("/people?open=p1", {
      "GET /api/session": columnEditor,
      "GET /api/people": () =>
        peopleHolding(
          [personWith("p1", "Avery Fictional", "files", { f1: held })],
          [documents],
        )(),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "POST /api/files/f1": () => Response.json(dock, { status: 201 }),
      "PATCH /api/people/p1": () => {
        held = [dock, survey];
        return Response.json({ changeSetId: s1 });
      },
      [`POST /api/undo/${s1}`]: () => {
        held = [survey];
        return savedAs(u1)();
      },
      [`GET /api/files/person/p1/f1/${dock.id}`]: () => new Response("png"),
    });
    await userEvent.upload(
      await within(await details()).findByLabelText("Add files to Documents"),
      new File(["png"], dock.name, { type: "image/png" }),
    );
    await userEvent.click(
      await within(await details()).findByRole("button", { name: dock.name }),
    );
    await screen.findByRole("region", { name: dock.name });
    await waitFor(() => {
      expect(fileIn(history)).toBe(`${dock.id}.p1`);
    });
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: dock.name })).toBeNull();
    });
    await waitFor(() => {
      expect(fileIn(history)).toBeNull();
    });
  });

  it("reads the image only once an Undo shown at once is saved", async () => {
    // Given an image added, then Undo pressed, which the server has yet to answer
    const dock = {
      id: "3d0c5a7e-1b2f-4c6d-8e9a-0f1b2c3d4e5f",
      name: "dock.png",
      type: "png",
      size: 4,
    };
    let held: object[] = [photo];
    let answerUndo: () => void = () => undefined;
    await openAt("/people?open=p1", {
      "GET /api/session": columnEditor,
      "GET /api/people": () =>
        peopleHolding(
          [personWith("p1", "Avery Fictional", "files", { f1: held })],
          [documents],
        )(),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "POST /api/files/f1": () => Response.json(dock, { status: 201 }),
      "PATCH /api/people/p1": () => {
        held = [dock, photo];
        return Response.json({ changeSetId: s1 });
      },
      [`POST /api/undo/${s1}`]: () =>
        new Promise<Response>((resolve) => {
          answerUndo = () => {
            held = [photo];
            resolve(savedAs(u1)());
          };
        }),
      [`GET ${photoAddress}`]: () => new Response("png"),
    });
    await userEvent.upload(
      await within(await details()).findByLabelText("Add files to Documents"),
      new File(["png"], dock.name, { type: "image/png" }),
    );
    await within(await details()).findByRole("button", { name: dock.name });
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(
        within(
          screen.getByRole("region", { name: "Avery Fictional" }),
        ).queryByRole("button", { name: dock.name }),
      ).toBeNull();
    });

    // When another image's preview is opened meanwhile
    await userEvent.click(
      within(await details()).getByRole("button", { name: photo.name }),
    );
    const image = within(await preview()).getByRole("img", {
      name: photo.name,
    });

    // Then it is read from its address only once the Undo is saved
    expect(image.hasAttribute("src")).toBe(false);
    answerUndo();
    await waitFor(() => {
      expect(image.getAttribute("src")).toBe(photoAddress);
    });
  });

  it("stays open as another file is removed", async () => {
    await openPreview();
    await userEvent.click(
      within(await details()).getByRole("button", {
        name: `Actions for ${survey.name}`,
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove file…" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: `Remove ${survey.name}?` }),
      ).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(await preview()).toBeDefined();
  });

  it("closes from Close preview", async () => {
    const { panel } = await openPreview();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Close preview" }),
    );
    await waitFor(() => {
      noPreview();
    });
  });

  it("says when the image can't be shown, and tries again", async () => {
    const { panel } = await openPreview();
    fireEvent.error(within(panel).getByRole("img", { name: photo.name }));
    expect(
      await within(panel).findByText(`Fathom could not load ${photo.name}.`),
    ).toBeDefined();
    await userEvent.click(
      within(panel).getByRole("button", { name: "Try again" }),
    );
    expect(within(panel).getByRole("img", { name: photo.name })).toBeDefined();
  });

  it("covers the screen on a narrow one, with no Maximize", async () => {
    onNarrowScreen();
    await open();
    await userEvent.click(
      await within(
        await screen.findByRole("dialog", { name: "Avery Fictional" }),
      ).findByRole("button", { name: photo.name }),
    );
    const panel = await screen.findByRole("dialog", { name: photo.name });
    expect(
      within(panel).queryByRole("button", { name: `Maximize ${photo.name}` }),
    ).toBeNull();
  });
});

describe("an image's preview in a note's place", () => {
  const noteOf = (person: string) =>
    screen.findByRole("region", { name: `Background for ${person}` });

  it("gives way to a note opened from the details", async () => {
    await openPreview();
    await userEvent.click(
      screen.getByRole("button", { name: "Open Background" }),
    );
    expect(await noteOf("Avery Fictional")).toBeDefined();
    noPreview();
  });

  it("goes back to the preview from a note on Back, and forward to the note again", async () => {
    const { history } = await openPreview();
    await waitFor(() => {
      expect(fileIn(history)).toBe(`${photo.id}.p1`);
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Open Background" }),
    );
    await noteOf("Avery Fictional");
    await waitFor(() => {
      expect(fileIn(history)).toBeNull();
    });
    act(() => {
      history.back();
    });
    expect(await preview()).toBeDefined();
    expect(
      screen.queryByRole("region", { name: "Background for Avery Fictional" }),
    ).toBeNull();
    act(() => {
      history.forward();
    });
    expect(await noteOf("Avery Fictional")).toBeDefined();
    noPreview();
  });

  it("waits for a note being changed, keeping focus on it", async () => {
    await open();
    await userEvent.click(
      await screen.findByRole("button", { name: "Open Background" }),
    );
    const note = await noteOf("Avery Fictional");
    await userEvent.click(within(note).getByText("Markdown"));
    await userEvent.type(
      within(note).getByRole("textbox", { name: "Markdown" }),
      " Again.",
    );
    await userEvent.click(
      within(await details()).getByRole("button", { name: photo.name }),
    );
    await waitFor(() => {
      expect(note.contains(document.activeElement)).toBe(true);
    });
    noPreview();
  });
});

describe("an image's preview kept in the address", () => {
  it("opens again from the address, as after a reload", async () => {
    await open(`/people?open=p1&file=${photo.id}.p1`);
    expect(
      within(await preview()).getByRole("img", { name: photo.name }),
    ).toBeDefined();
  });

  it("opens nothing for a file the person doesn't hold", async () => {
    const { history } = await open(
      "/people?open=p1&file=00000000-0000-4000-8000-0000000000ff.p1",
    );
    await details();
    noPreview();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(fileIn(history)).not.toBeNull();
  });

  it("opens nothing for another person's file, and is taken out of the address", async () => {
    const { history } = await open(`/people?open=p2&file=${photo.id}.p1`);
    await screen.findByRole("region", { name: "Blake Fictional" });
    await waitFor(() => {
      expect(fileIn(history)).toBeNull();
    });
    noPreview();
  });

  it("opens nothing for a file that is neither an image nor a PDF", async () => {
    await open(`/people?open=p1&file=${survey.id}.p1`);
    await details();
    expect(screen.queryByRole("region", { name: survey.name })).toBeNull();
  });
});

describe("a file that is neither an image nor a PDF", () => {
  it("still downloads from its name, opening no preview", async () => {
    const names = downloads();
    await open();
    await userEvent.click(
      await within(await details()).findByRole("button", { name: survey.name }),
    );
    await waitFor(() => {
      expect(names).toEqual([survey.name]);
    });
    expect(screen.queryByRole("region", { name: survey.name })).toBeNull();
  });
});
