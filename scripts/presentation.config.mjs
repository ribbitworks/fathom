// SPDX-License-Identifier: Apache-2.0

// How Marp builds the new-user presentation: one HTML file that can be sent or opened anywhere, its
// pictures held inside it and its links to Help going to the pages in Fathom's public repository.

import { readFileSync } from "node:fs";
import { extname } from "node:path";

const slides = new URL(
  "../docs/presentation/starting-with-fathom.md",
  import.meta.url,
);
const repository = new URL("../", import.meta.url);
const published = "https://github.com/ribbitworks/fathom/blob/main/";
const types = { ".png": "image/png", ".svg": "image/svg+xml" };

const isRelative = (address) => !/^(?:[a-z]+:|#)/iu.test(address);

export const pictureHeld = (address) => {
  const file = new URL(address, slides);
  const type = types[extname(file.pathname)];
  if (type === undefined) throw new Error(`${address} is neither PNG nor SVG`);
  return `data:${type};base64,${readFileSync(file).toString("base64")}`;
};

const pagePublished = (address) =>
  published + new URL(address, slides).href.slice(repository.href.length);

const standsAlone = (markdown) => {
  // Before Marp reads which pictures go beside the words, which it draws from a copy of the address.
  markdown.core.ruler.after("inline", "stands_alone", ({ tokens }) => {
    for (const token of tokens.flatMap(({ children }) => children ?? [])) {
      const [name, held] =
        token.type === "image"
          ? ["src", pictureHeld]
          : token.type === "link_open"
            ? ["href", pagePublished]
            : [];
      const address = name && token.attrGet(name);
      if (!address || !isRelative(address)) continue;
      token.attrSet(name, held(address));
      const picture = token.meta?.marpitImage;
      if (picture) picture.url = token.attrGet(name);
    }
  });
};

export default {
  engine: ({ marp }) => marp.use(standsAlone),
  html: false,
  // Found from this file's folder.
  themeSet: "../docs/presentation/theme.css",
};
