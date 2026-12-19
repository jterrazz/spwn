# failure

One error, with its code, its type, its exit status and its repair.

## Owns

- [Modes](mode.ts) give each expected failure a code, an explanation and a repair.
- [Failures](failure.ts) carry the subject and type to the caller.

## Never

- Chooses how a face draws an error or which commands it offers.
- Authorizes a retry. The repair describes what the caller can do next.

## What exit status should a face report?

| Result                                    | Exit |
| ----------------------------------------- | ---- |
| Success                                   | 0    |
| Failed                                    | 1    |
| Refused, missing or awaiting confirmation | 2    |

See [failure tests](__tests__/failure.test.ts) for the mapping and how an error is carried.
