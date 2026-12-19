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
