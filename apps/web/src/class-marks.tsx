// SPDX-License-Identifier: Apache-2.0

// The mark of the class an item's values belong to, its symbol, and a class named in words, drawn
// the same on every page, beside the marks of status-mark.tsx.

import { classNames, type Tier } from "@fathom/shared";
import { Icon, type IconName } from "./icons.tsx";
import marks from "./status-mark.module.css";
import { Tipped } from "./table-tips.tsx";

// The words for a class's mark, as a header's spoken name adds them: none for General.
export const classWords = (dataClass: Tier | undefined): string[] =>
  dataClass === undefined || dataClass === "general"
    ? []
    : // The class is always one of the fixed classes.
      // eslint-disable-next-line security/detect-object-injection
      [classNames[dataClass]];

// A class's symbol's size, as its mark's --mark-size in status-mark.module.css gives it too, so it is
// centred as every mark is.
const symbolSize = 12;

const classSymbols: Record<Tier, IconName> = {
  general: "generalData",
  personal: "personalData",
  confidential: "confidentialData",
};

function ClassSymbol({ dataClass }: { dataClass: Tier }) {
  return (
    // The class is always one of the fixed classes.
    // eslint-disable-next-line security/detect-object-injection
    <Icon name={classSymbols[dataClass]} size={symbolSize} />
  );
}

// The class of data an item's values belong to, as its symbol before the item, so nobody shares
// them by mistake, naming the class as its tip; nothing for General, which everyone reaching the page
// sees. The item it marks says the class aloud.
export function ClassMark({ dataClass }: { dataClass: Tier }) {
  return classWords(dataClass).map((words) => (
    <Tipped
      key={words}
      tip={words}
      className={[marks.classSymbol, marks.dotPlace].join(" ")}
    >
      <ClassSymbol dataClass={dataClass} />
    </Tipped>
  ));
}

// A class named in words, its symbol before its name. General has a symbol here too, so no class in
// a list of them is drawn differently, though an item in General is left unmarked.
export function ClassName({ dataClass }: { dataClass: Tier }) {
  return (
    <span className={marks.className}>
      <span className={[marks.classSymbol, marks.dotPlace].join(" ")}>
        <ClassSymbol dataClass={dataClass} />
      </span>
      {/* The class is always one of the fixed classes. */}
      {/* eslint-disable-next-line security/detect-object-injection */}
      {classNames[dataClass]}
    </span>
  );
}
