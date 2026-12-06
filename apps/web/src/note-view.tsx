// SPDX-License-Identifier: Apache-2.0

// A note as it reads: its Markdown shown with only what notes allow, its links followed safely and
// its checkboxes named by their items' words.

import { helpLink, isNoteColour, shownLinkText } from "@fathom/shared";
import { Link as PageLink } from "@tanstack/react-router";
import {
  type ChangeEvent,
  createContext,
  type ReactNode,
  useContext,
  useRef,
} from "react";
import ReactMarkdown, { type ExtraProps } from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { helpDestination, helpPage } from "./help-pages.ts";
import classes from "./note-editor.module.css";
import { colourText, shownAddress, shownOnly } from "./note-format.ts";

type ShownElement = NonNullable<ExtraProps["node"]>;

// A list item's own words, without those of the lists inside it.
const itemWords = (element: ShownElement): string =>
  element.children
    .map((child) => {
      if (child.type === "text") return child.value;
      if (
        child.type !== "element" ||
        child.tagName === "ul" ||
        child.tagName === "ol"
      )
        return "";
      return itemWords(child);
    })
    .join("");

// The words of the list item a checkbox is in, which name it.
const CheckboxName = createContext<string | undefined>(undefined);

function NoteCheckbox({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: ((event: ChangeEvent<HTMLInputElement>) => void) | undefined;
}) {
  return (
    <input
      type="checkbox"
      aria-label={useContext(CheckboxName)}
      checked={checked}
      disabled={onChange === undefined}
      readOnly={onChange === undefined}
      onChange={onChange}
    />
  );
}

// A link in a note as it reads: to a Help page, it stays in Fathom, named by the page's title when
// it has no text of its own; to a web address, it opens in a new tab, without telling the site
// which page it came from.
function NoteLink({ href, children }: { href: string; children: ReactNode }) {
  const help = helpLink(href);
  if (help !== undefined) {
    // A link that only repeats its address shows the page's title instead.
    const title = children === href ? helpPage(help.page)?.title : undefined;
    return <PageLink {...helpDestination(help)}>{title ?? children}</PageLink>;
  }
  const shown =
    typeof children === "string" ? shownLinkText(href, children) : children;
  return (
    <a
      href={href === "" ? undefined : href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {shown}
    </a>
  );
}

// A note as it reads, from its Markdown, with checkboxes ticked by clicking them where the note may
// change, and, on a Help page, its headings as anchors that links can lead to.
export function NoteView({
  note,
  onToggle,
  anchors = false,
}: {
  note: string;
  // Ticks or unticks a checkbox, by its place among the note's checkboxes.
  onToggle?: (at: number) => void;
  anchors?: boolean;
}) {
  const view = useRef<HTMLDivElement>(null);
  return (
    <div ref={view} className={classes.view}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        urlTransform={shownAddress}
        // Anchors are added after sanitising, which would otherwise rename them.
        rehypePlugins={[
          rehypeRaw,
          [rehypeSanitize, shownOnly],
          ...(anchors ? [rehypeSlug] : []),
        ]}
        components={{
          li: ({ node, className, children }) => (
            <li className={className}>
              <CheckboxName.Provider
                value={node && itemWords(node).trim().replace(/\s+/gu, " ")}
              >
                {children}
              </CheckboxName.Provider>
            </li>
          ),
          input: ({ checked }) => (
            <NoteCheckbox
              checked={checked === true}
              onChange={
                onToggle &&
                ((event) => {
                  const boxes = [
                    ...(view.current as HTMLDivElement).querySelectorAll(
                      'input[type="checkbox"]',
                    ),
                  ];
                  onToggle(boxes.indexOf(event.currentTarget));
                })
              }
            />
          ),
          a: ({ href = "", children }) => (
            <NoteLink href={href}>{children}</NoteLink>
          ),
          span: ({ children, ...props }) => {
            const colour = (props as { "data-colour"?: string })["data-colour"];
            return (
              <span
                style={
                  isNoteColour(colour)
                    ? { color: colourText(colour) }
                    : undefined
                }
              >
                {children}
              </span>
            );
          },
        }}
      >
        {note}
      </ReactMarkdown>
    </div>
  );
}
