// SPDX-License-Identifier: Apache-2.0

// Tests for phrases: their plain text, their parts marked when shown, one by one or in a run, and a
// linked value taking its value's weight, and a name's colour as its square.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  lightPhrasesChars,
  type Phrase,
  PhraseList,
  PhraseText,
  phraseText,
} from "./phrase.tsx";
import { testTheme } from "./test-support.tsx";

const renamed: Phrase = [
  { strong: "Name" },
  " from ",
  { value: "Level" },
  " to ",
  { value: "Grade" },
];

describe("phrases in a table's cell", () => {
  it("are drawn wider than their words by each value's ground", () => {
    expect(lightPhrasesChars([renamed, renamed])).toBe(2);
    expect(lightPhrasesChars([["No values"]])).toBe(0);
    const medium = (text: string, weight = 400) =>
      text.length * (weight === 500 ? 1.25 : 1);
    expect(lightPhrasesChars([renamed], medium)).toBe(2);
  });
});

describe("a phrase", () => {
  it("reads as plain text, and marks its field and values when shown", () => {
    expect(phraseText(renamed)).toBe("Name from Level to Grade");
    const { container } = render(<PhraseText phrase={renamed} />);
    expect(container.textContent).toBe("Name from Level to Grade");
    expect(container.querySelector("strong")?.textContent).toBe("Name");
    expect(
      [...container.querySelectorAll("span")].map(
        ({ textContent }) => textContent,
      ),
    ).toEqual(["Level", "Grade"]);
  });

  it("draws a mark of punctuation straight after a value against it, with nothing between", () => {
    // Given a value followed by a comma, as a draft's line names who made it
    const phrase: Phrase = [
      { strong: "Name" },
      " to ",
      { value: "Spoken languages" },
      ", by Fictional Editor",
    ];

    // When it is shown
    const { container } = render(<PhraseText phrase={phrase} />);

    // Then its text is unchanged, and the comma is drawn against the value
    expect(container.textContent).toBe(
      "Name to Spoken languages, by Fictional Editor",
    );
    const mark = container.querySelector('[class*="phraseMark"]');
    expect(mark?.textContent).toBe(",");
    expect(mark?.previousElementSibling?.textContent).toBe("Spoken languages");
  });

  it("marks punctuation only straight after a value, not after a field's name", () => {
    // Given punctuation after a field's name, and words after a value that start with a space
    const phrase: Phrase = [
      { value: "P1" },
      " and ",
      { strong: "Grade" },
      ", by Fictional Editor",
    ];

    // When it is shown
    const { container } = render(<PhraseText phrase={phrase} />);

    // Then nothing is marked
    expect(container.querySelector('[class*="phraseMark"]')).toBeNull();
  });

  it("marks punctuation that is all of the words after a value", () => {
    const { container } = render(
      <PhraseText phrase={[{ value: "P1" }, "."]} />,
    );
    expect(container.textContent).toBe("P1.");
    expect(container.querySelector('[class*="phraseMark"]')?.textContent).toBe(
      ".",
    );
  });

  it("marks punctuation after a value in the lighter form too", () => {
    const { container } = render(
      <PhraseList
        phrases={[[{ value: "P1" }, ", by Fictional Editor"]]}
        light
      />,
    );
    expect(container.querySelector('[class*="phraseMark"]')?.textContent).toBe(
      ",",
    );
  });

  it("draws the semicolon setting several apart against a value ending the one before", () => {
    // Given two phrases, the first ending with a value
    const { container } = render(
      <PhraseList phrases={[renamed, [{ strong: "Week starts on" }]]} />,
    );

    // Then the semicolon is drawn against that value
    const mark = container.querySelector('[class*="phraseMark"]');
    expect(mark?.textContent).toBe(";");
    expect(mark?.previousElementSibling?.textContent).toBe("Grade");
  });

  it("keeps a short value whole on one line, and lets a long one wrap", () => {
    // Given a short value and a long one
    const long = "A long description of what the feature does, ".repeat(2);
    const { container } = render(
      <PhraseText
        phrase={[
          { value: "Mon, Tue, Wed, Thu, Fri" },
          " and ",
          { value: long },
        ]}
      />,
    );

    // Then only the short one is kept whole
    const [short, wrapping] = container.querySelectorAll("span");
    expect(short?.className).toMatch(/phraseWhole/);
    expect(wrapping?.className).not.toMatch(/phraseWhole/);
  });

  it("keeps a value of up to 30 characters whole, and one longer not", () => {
    const { container } = render(
      <PhraseText
        phrase={[{ value: "x".repeat(30) }, " and ", { value: "y".repeat(31) }]}
      />,
    );
    const [thirty, thirtyOne] = container.querySelectorAll("span");
    expect(thirty?.className).toMatch(/phraseWhole/);
    expect(thirtyOne?.className).not.toMatch(/phraseWhole/);
  });

  it("keeps a short field's name whole too", () => {
    const { container } = render(
      <PhraseText phrase={[{ strong: "Week starts on" }, " from Monday"]} />,
    );
    expect(container.querySelector("strong")?.className).toMatch(/phraseWhole/);
  });

  it("sets several apart with semicolons", () => {
    const { container } = render(
      <PhraseList
        phrases={[renamed, ["Required set to ", { value: "Yes" }]]}
      />,
    );
    expect(container.textContent).toBe(
      "Name from Level to Grade; Required set to Yes",
    );
  });
});

describe("a linked value in a phrase", () => {
  it("inherits its value's weight, as a record's link in a panel does", () => {
    render(
      <MantineProvider theme={testTheme}>
        <PhraseText
          phrase={[
            { strong: "Manager" },
            { value: "Fictional Manager", onShow: () => undefined },
          ]}
        />
      </MantineProvider>,
    );
    expect(
      screen.getByRole("button", { name: "Fictional Manager" }).style
        .fontWeight,
    ).toBe("inherit");
  });

  it("draws a name's colour as its square before it, leaving the text alike", () => {
    const phrase: Phrase = [
      { strong: "Offline Sync", colour: "teal" },
      " ",
      { value: "50%" },
    ];
    const { container } = render(
      <MantineProvider theme={testTheme}>
        <PhraseText phrase={phrase} />
      </MantineProvider>,
    );
    expect(phraseText(phrase)).toBe("Offline Sync 50%");
    // After the styles the theme adds
    expect(container.textContent.endsWith("Offline Sync 50%")).toBe(true);
    expect(container.querySelector("[data-colour]")).not.toBeNull();
  });
});
