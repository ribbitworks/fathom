// SPDX-License-Identifier: Apache-2.0

// Tests for a timeline's diamond, which marks a single day, as a release's Ships on does.

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { timelineClasses } from "./page-styles.ts";
import { TimelineDiamond } from "./timeline-diamond.tsx";

describe("a timeline's diamond", () => {
  it("is drawn at the day given, with the classes and words given, as a list item or not", () => {
    const { container } = render(
      <ul>
        <TimelineDiamond
          as="li"
          left="42px"
          className={timelineClasses.timelineShips}
          data-tip="Fictional One ships Mar 31, 2027"
        />
      </ul>,
    );
    const diamond = container.querySelector("li") as HTMLElement;
    expect(diamond.className).toBe(
      `${String(timelineClasses.timelineDiamond)} ${String(timelineClasses.timelineShips)}`,
    );
    expect(diamond.style.left).toBe("42px");
    expect(diamond.dataset.tip).toBe("Fictional One ships Mar 31, 2027");

    const alone = render(<TimelineDiamond left="0px" aria-hidden />);
    expect(alone.container.firstElementChild?.tagName).toBe("SPAN");
  });
});
