// SPDX-License-Identifier: Apache-2.0

// A change that no longer fits what others have changed since, refused with what to do. A discard
// that submits it words the reason its own way, so the reason is kept apart.

import { ConflictError } from "../errors.ts";

export class MisfitError extends ConflictError {
  readonly reason: string;

  constructor(reason: string) {
    super(`${reason} Change or discard that change, then submit again.`);
    this.reason = reason;
  }
}
