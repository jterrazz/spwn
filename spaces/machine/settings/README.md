# settings

The settings of a machine, each one read, applied and turned off by its declared effect.

It is the example of a brick that needs another, and of a slot: `settings` asks `machines` through its contract alone, and what makes a name a setting is filled from outside, by data or by code.

```sh
.artifacts/go/spwn-next settings set dev timezone utc
.artifacts/go/spwn-next settings get dev timezone --json
```

## Read it in five minutes

1. `contract/settings.go`, `errors.go`: two calls and the ways they fail.
2. `contract/slot.go`: the slot `setting`, and the two ways to fill it.
3. `internal/domain/setting.go`: the rule: a setting that lists its values takes no other.
4. `internal/application/settings.go`: `setting` is the whole dispatch: the fleet asked through `call.Ask`, then a filler found by its key, else an entry of the store. No name of a setting is written there.
5. `internal/application/ports/ports.go`: the shelf and the values; `files/` and `fake/` pass the one suite of `portstest/`.
6. `composition.go`: `Compose` receives the calls the brick may ask and the fillers the program lists.
7. `specs/settings_test.go`: every declared outcome, `machines` stood in for by its contract, the slot filled both ways.

## The slot, filled twice

| Filled by | Where                                             | What it takes to add one                          |
| --------- | ------------------------------------------------- | ------------------------------------------------- |
| data      | `store/setting/<name>/entry.yaml`                 | a folder and a file: no code, no rebuild          |
| code      | a `Filler` a brick offers, listed by the program  | an adapter in its brick, one line in `apps/spwn/` |

Adding either leaves this brick untouched, and a rule refuses a file here that names a key filled by code.

## Owns

- The value a setting has on a machine, and the files `.spwn/settings/<machine>.json`.
- The calls `settings.set` and `settings.get`, and every error code that starts with `settings.`.
- The slot `setting`: its shape, and the order in which its fillers are asked.

## Never

- Whether a machine exists or runs: `machines`, asked through `machines.list`; its `internal/` is closed to this brick.
- The name of a setting, or what one does: a filler, in the store or in the brick that owns the noun.
- The entries of the store: `store/setting/`, as data.
- Choosing which fillers exist: `apps/spwn/composition`.

## What is a seed here

- The entries are read by this brick's own adapter, until `primitives/store` opens.
- A setting is set and read; nothing turns one off yet.
