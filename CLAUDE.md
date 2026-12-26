# Working on Spwn

Start at [the manual](docs/README.md) and read the README of the unit you will change.

| Question                                           | Open                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Which unit owns this?                              | [Map](docs/reference/map.md) and [architecture](docs/concepts/architecture.md)                            |
| Is this a feature or something a machine can have? | [Extension API](docs/reference/extension-api.md) and [plugin manifest](docs/reference/plugin-manifest.md) |
| How do I change it?                                | [Develop](docs/guides/develop.md) and the [Makefile](Makefile)                                            |
| What proves the change?                            | [Test](docs/guides/test.md) and [the repository rules](specs/architecture/README.md)                      |
| What did the maintainer decide?                    | [Decision index](docs/reference/decisions.md)                                                             |

## Before editing

- Keep ownership in one place. Read the unit's declaration, public contract and nearest spec.
- Check a handoff against the tools available now and their input rules. If a
  saved command or setup cannot work, use the supported path directly. Run a
  known refusal only when the task needs evidence of that refusal.
- For [test fixtures](docs/guides/test.md#prove-a-command-with-a-story), check
  both the installed runner's schema and the suite's own restrictions.
- Begin each unit README with its declared purpose. Name what a living brick owns and what it never does.
- Keep the core independent of particular extensions, including in its tests. Use the example extension for proof.
- Use only `core/extension` for a feature and only `core/plugin` for a store effect. Register each with its owner.
- Declare [configuration](docs/reference/configuration.md) in a section. In product TypeScript, only the engine's
  [process adapter](core/engine/engine/internal/infrastructure/process/environment.ts) reads the environment.
  The CLI resolves its own launcher from the project file.
- Start a behavior change with a failing spec. Keep fakes in test code and real machines out of the default run.
- Use only detached `// invariant:` or `// value:` blocks for product comments.
  Keep `// Given -` and `// Then -` markers in tests.

## Before handing back

- Regenerate the reference from its owners with `make generate`. Review the diff, including the examples.
- Run the relevant proofs and `make lint`. Say which environments you exercised and what remains unproved.
- Check outputs in this run's directory. When no files may match, enumerate the directory
  before filtering. The shell can reject a wildcard before the command starts.
- Route the reader to the page that owns the fact. Keep decision records intact.
