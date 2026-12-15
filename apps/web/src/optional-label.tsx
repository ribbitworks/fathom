// SPDX-License-Identifier: Apache-2.0

// A field's label with "(optional)" after it, dimmed.

import { pageClasses } from "./page-styles.ts";

export function OptionalLabel({ label }: { label: string }) {
  return (
    <>
      {label} <span className={pageClasses.optional}>(optional)</span>
    </>
  );
}
