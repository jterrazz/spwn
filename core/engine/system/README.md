# system

The one door to the programs and the files of a computer.

## Owns

- [System contracts](contract/) for processes, files, terminals and native services.
- [Application operations](internal/application/) that constrain what the caller can ask of the host.
- The [local adapter](internal/infrastructure/local/) that reaches the
  [native door](../../../native/door/README.md).

## Never

- Chooses which feature may change a machine.
- Treats an admin claim on a step as permission to perform it.

## Which boundary should I test?

| Change                          | Read                                                | Exercise                      |
| ------------------------------- | --------------------------------------------------- | ----------------------------- |
| A path, owner or file operation | [Files](internal/application/files.ts)              | [File specs](specs/files/)    |
| An admin plan                   | [Root operations](internal/application/root/)       | [Root specs](specs/root/)     |
| A call into the native addon    | [Local door](internal/infrastructure/local/door.ts) | [System specs](specs/system/) |

Start with the model in the [test package](../../../packages/test/double/README.md).
Use [the test guide](../../../docs/guides/test.md) to choose a guest for real operations.

## Which limits apply?

- A [local command](contract/local.ts) gets its declared environment. Give an
  absolute program path or a name found on that environment's `PATH`. Send
  private input on stdin. The default [output budget](internal/application/runner.ts)
  is 1 MiB for stdout and stderr together. A nonzero exit is a result.
  Failure to start, cancellation and excess output can throw.
- The [file interface](contract/files.ts) works under an opened root. A read
  takes a clean relative path and a byte limit. It rejects links along the
  path, files with multiple names and files over the limit. A write checks
  the version seen, needs an existing parent and preserves an existing mode.
  Tightening permissions only reduces them, to at most `0600` for a file
  and `0700` for a directory.
- [Archive defaults](internal/domain/archive.ts) allow 64 MiB total and
  10,000 entries. The caller can set tighter bounds. A folder move refuses
  an existing destination. Check both locations after an interruption.
- The host and a [guest](internal/application/root/guest.ts) have different
  admin paths. A request still needs an authorized plan. See the
  [pending isolation checks](../../../specs/acceptance/README.md#does-authorization-stay-with-one-plan).
