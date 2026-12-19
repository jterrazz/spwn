# example

The smallest extension that gives one of everything.

It is the specimen: the proofs of the core and of the hosts are run on it, so none of them names an extension a program ships. It is one file on purpose, with no layer: to read how an extension is written, open `__legacy__/go/extensions/accounts/extension.go` instead.

## Owns

- One contribution to each concept of the API: a kind and the entry it ships, a call, a key, a page, a check, a job, a history, a section of the configuration.

## Never

- A place in a program: `__legacy__/go/app/extensions.go` does not list it.
- A behaviour worth keeping: what a product needs is an extension of its own.
