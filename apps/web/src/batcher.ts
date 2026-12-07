// SPDX-License-Identifier: Apache-2.0

// Asking the server about many things at once: every one a page draws in one request.

interface Waiting<Named> {
  resolve: (named: Named) => void;
  reject: (error: unknown) => void;
}

// Answers each key asked for, sending every key asked for before the request goes, each once, in
// requests of at most as many keys as the server answers at once. A key the server leaves out is a
// failure, unless it is answered as missing, which is no failure to try again.
export function createBatcher<Named>(
  send: (keys: readonly string[]) => Promise<readonly Named[]>,
  schedule: (run: () => void) => void,
  keyOf: (named: Named) => string,
  most: number,
  missing?: (key: string) => Named,
): (key: string) => Promise<Named> {
  let waiting = new Map<string, Waiting<Named>[]>();
  const sendWaiting = () => {
    const asked = waiting;
    waiting = new Map();
    const entries = [...asked];
    for (let start = 0; start < entries.length; start += most) {
      const some = entries.slice(start, start + most);
      send(some.map(([key]) => key)).then(
        (answers) => {
          for (const [key, waiters] of some) {
            const named =
              answers.find((answer) => keyOf(answer) === key) ?? missing?.(key);
            for (const { resolve, reject } of waiters) {
              if (named === undefined) reject(new Error(`${key} wasn't named`));
              else resolve(named);
            }
          }
        },
        (error: unknown) => {
          for (const [, waiters] of some) {
            for (const { reject } of waiters) reject(error);
          }
        },
      );
    }
  };
  return (key) =>
    new Promise((resolve, reject) => {
      const first = waiting.size === 0;
      waiting.set(key, [...(waiting.get(key) ?? []), { resolve, reject }]);
      if (first) schedule(sendWaiting);
    });
}

// Every name drawn in one go is asked for before the request is sent.
export const afterDrawing = (run: () => void): void => {
  setTimeout(run, 0);
};
