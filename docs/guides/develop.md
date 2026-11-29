# Develop

How a change is made: where it goes, and the loop that carries it.

## Where a change goes

- A feature the product can lose is an extension: a folder of `extensions/`, written against `core/extension` alone, and one line of `apps/spwn/extensions.go`. Copy `extensions/accounts/`.
- A noun the product cannot lose is a brick of `core/machine` or `core/agent`.
- Something that stands alone, needing the kernel and nothing else, is a primitive.
- A new concept of the API is added to `core/extension` when a living extension needs it, with `API` raised.
- A thing a machine can have is a plugin: a folder of `store/plugins/` and its manifest, `entry.yaml`, which holds the keys of `core/plugin` and no other. A new key is added to `core/plugin` when a plugin needs it, with its `API` raised and every manifest carrying the new number.

## The loop

```sh
make install             # the TypeScript members
make skeleton-generate   # manifests, skills, types, displays, the references, the surfaces, the borders
make fix                 # gofmt and every fixer
make skeleton            # gofmt, vet, the rules with their fixtures, every test
make lint                # the same, and every gate of the TypeScript toolchain
```

What is generated is committed, and checked fresh by `make skeleton`. A unit declares its section of the configuration and is handed it: nothing reads the environment but the engine's adapter.
