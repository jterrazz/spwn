# Test

What proves a change: the rules that read the tree, and the proofs that build the program and run it.

## The rules

`specs/architecture/skeleton/rules.go` lists them, each with what it protects. Every rule has fixtures in `skeleton_test.go`: the smallest sound tree with one thing wrong, refused by that rule, in its words. A rule with no fixture fails the suite.

## The proofs

- **The specs of a unit** state every declared outcome of every call, once, with exact streams: `specs/` in each brick and each extension.
- **The conformance suite**, `core/extension/extensiontest`, is run by the specs of every extension: what passes it can be held by the core.
- **The deletion test**, `apps/spwn/specs/deletion_test.go`, copies the tree, deletes each extension and its line, regenerates, builds, runs the proofs of the core, and compares every file written by hand.
- **The coverage test**, `TestEveryConceptOfTheAPIIsUsedByALivingExtension`, fails when a concept of the API is used by no living extension; `TestEveryContributionPointIsUsedByAPluginOfTheStore` does the same for the keys of the manifest of a plugin. Both tables are `docs/reference/api-coverage.md`, generated.
- **The wire test** proves the documents of the core are the same bytes with no extension and with all.
- **The story**, `apps/spwn/specs/story_test.go`, crosses the program through the built binary.

## Run them

```sh
make skeleton           # all of the above
make skeleton-borders   # one line per rule and per proof, with its verdict
make test               # the Go module, then each TypeScript member
```

A machine in a proof is a stand-in: `core/machine/machine/standin` for the built binary, `extensiontest.NewMachine` for an extension.
