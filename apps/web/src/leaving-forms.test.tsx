// SPDX-License-Identifier: Apache-2.0

// Tests of a page's forms as it goes on: within the page it asks, and to another page or tab it
// leaves the asking to the register of unsaved work.

import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { noteQuestion } from "./discard-question.tsx";
import { type LeftForm, useLeavingForms } from "./leaving-forms.ts";
import type { UnsavedWork } from "./unsaved-work.tsx";

const registered: UnsavedWork[] = [];
vi.mock("./unsaved-work.tsx", () => ({
  useUnsavedWork: (work: UnsavedWork) => {
    registered.push(work);
  },
}));

const newQuestion = { title: "Discard the new gadget?", keep: "Keep adding" };

const form = (held: boolean, saving = false): LeftForm => ({
  saving,
  question: held ? newQuestion : undefined,
  close: vi.fn(),
});

function renderForms(forms: LeftForm[], changing = false) {
  const notes = { changing, discard: vi.fn() };
  const ask = vi.fn((_question: unknown, onDiscard: () => void) => {
    onDiscard();
  });
  const { result } = renderHook(() => useLeavingForms(forms, notes, ask));
  return { ...result.current, notes, ask, go: vi.fn() };
}

beforeEach(() => {
  registered.length = 0;
});

describe("useLeavingForms", () => {
  it("holds the first question its forms ask, and closes them all on discard", () => {
    const forms = [form(false), form(true)];
    renderForms(forms);
    const work = registered.at(-1);
    expect(work?.question).toBe(newQuestion);
    work?.discard();
    for (const { close } of forms) expect(close).toHaveBeenCalledOnce();
  });

  it("holds nothing of a form saving, its record being added, and leaves it open on discard", () => {
    const saving = form(true, true);
    const held = form(true);
    renderForms([saving, held]);
    const work = registered.at(-1);
    expect(work?.question).toBe(newQuestion);
    work?.discard();
    expect(saving.close).not.toHaveBeenCalled();
    expect(held.close).toHaveBeenCalledOnce();
  });

  it("asks before going on within the page, then gives everything up", () => {
    const forms = [form(true), form(false)];
    const { leave, notes, ask, go } = renderForms(forms, true);
    leave(go);
    expect(ask).toHaveBeenCalledWith(newQuestion, expect.any(Function));
    expect(notes.discard).toHaveBeenCalledOnce();
    for (const { close } of forms) expect(close).toHaveBeenCalledOnce();
    expect(go).toHaveBeenCalledOnce();
  });

  it("asks about a note being changed when no form holds anything", () => {
    const { leave, ask, go } = renderForms([form(false)], true);
    leave(go);
    expect(ask).toHaveBeenCalledWith(noteQuestion, expect.any(Function));
  });

  it("goes to another place without asking, keeping what is held for the register", () => {
    const held = form(true);
    const empty = form(false);
    const { leavePlace, notes, ask, go } = renderForms([held, empty], true);
    leavePlace(go);
    expect(ask).not.toHaveBeenCalled();
    expect(held.close).not.toHaveBeenCalled();
    expect(empty.close).toHaveBeenCalledOnce();
    expect(notes.discard).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledOnce();
  });

  it("gives up a note left unchanged on going to another place", () => {
    const { leavePlace, notes, go } = renderForms([form(false)]);
    leavePlace(go);
    expect(notes.discard).toHaveBeenCalledOnce();
  });

  it("goes nowhere while a form is saving", () => {
    const { leave, leavePlace, ask, go } = renderForms([form(true, true)]);
    leave(go);
    leavePlace(go);
    expect(ask).not.toHaveBeenCalled();
    expect(go).not.toHaveBeenCalled();
  });
});
