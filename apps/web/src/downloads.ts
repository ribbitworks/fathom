// SPDX-License-Identifier: Apache-2.0

// Saving a file through the browser's own download, which saves where its settings say, asking first
// if they say so.

// How long the browser keeps a downloaded file, in milliseconds.
const keptForSaving = 60_000;

export function saveBlob(name: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Let go of the file once the browser has had time to start saving it; letting go at once can
  // stop Safari and Firefox saving it.
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, keptForSaving);
}
