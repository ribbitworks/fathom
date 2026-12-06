// SPDX-License-Identifier: Apache-2.0

// Adding files to a record's Files value, whether chosen or pasted.

import {
  checkedUpload,
  type FileRef,
  fileLimits,
  pastedFileName,
  tooManyFiles,
} from "@fathom/shared";
import { describeProblem, sendFile } from "./api.ts";

// The first refusal of the files chosen, beside those already held, before any is sent.
export function choiceRefusal(
  called: string,
  held: readonly FileRef[],
  chosen: readonly Pick<File, "name" | "size">[],
): string | undefined {
  if (held.length + chosen.length > fileLimits.perCell) {
    return tooManyFiles(called);
  }
  for (const file of chosen) {
    const checked = checkedUpload(called, file.name, file.size);
    if ("refusal" in checked) return checked.refusal;
  }
  return undefined;
}

// The files a paste carries, a screenshot named by the day it was pasted.
export const pastedFiles = (
  pasted: Pick<DataTransfer, "files">,
  day: string,
): File[] =>
  Array.from(pasted.files, (file) => {
    const name = pastedFileName(file.name, file.type, day);
    return name === file.name
      ? file
      : new File([file], name, { type: file.type });
  });

// Sends the files given to a column, once every one passes its checks beside those held, and gives
// them as sent, the last given first, as the newest; or why none was added. Told as the first is
// sent, as checking takes no time.
export async function addFiles(
  column: { key: string; label: string },
  held: readonly FileRef[],
  given: readonly File[],
  onSending: () => void,
): Promise<{ added: FileRef[] } | { refusal: string }> {
  const refused = choiceRefusal(column.label, held, given);
  if (refused !== undefined) return { refusal: refused };
  onSending();
  const added: FileRef[] = [];
  let sending = "";
  try {
    for (const file of given) {
      sending = file.name;
      added.unshift(await sendFile(column.key, file));
    }
    return { added };
  } catch (error) {
    const fallback =
      given.length === 1
        ? `${sending} couldn't be added. Try again.`
        : `${sending} couldn't be sent, so no file was added. Try again.`;
    const reason = describeProblem(error, fallback);
    return {
      refusal:
        given.length === 1 || reason === fallback
          ? reason
          : `${reason}, so no file was added`,
    };
  }
}
