# failure

One error, with its code, its type, its exit status and its repair.

## Owns

- [Modes](mode.ts) give each expected failure a code, an explanation and a repair.
- [Failures](failure.ts) carry the subject and type to the caller.

## Never

- Chooses how a face draws an error or which commands it offers.
- Authorizes a retry. The repair describes what the caller can do next.

## Which words can I report?

A failure screens its subject and echoes up to 4,096 characters followed by
an ellipsis if truncated. `said()` screens the cause's message. `unwrap()`
exposes the original cause for inspection. Keep it out of logs. Even
[screened text](../secret/README.md) can contain private information.
The [command tests](../command/__tests__/carried.test.ts) exercise the
recognized shapes across the boundary between the engine and a face.

## Which exit status comes from the failure type?

| Result                                    | Exit |
| ----------------------------------------- | ---- |
| Success                                   | 0    |
| Failed                                    | 1    |
| Refused, missing or awaiting confirmation | 2    |

See [failure tests](__tests__/failure.test.ts) for this mapping. The
[CLI](../../../../docs/reference/commands.md#what-can-a-script-rely-on) also
reports an unavailable app, interruptions and the status of some child processes.
