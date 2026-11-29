# spec

The specification kinds, their runner and their lint rules, which prove a thing is as asked.

It is the example of a primitive in TypeScript, with the `package/` a stranger installs alone: one exported function, `check`, and one rule.

```ts
import { check } from '@spwn/spec';

check([{ files: ['help.spec.yaml'], name: 'cli' }]);
```

## Read it in five minutes

1. `package/src/contract/finding.ts`: the two documents, `Folder` in and `Finding` out.
2. `package/src/internal/domain/has-runner.ts`: the rule, pure: a folder of specifications holds its runner.
3. `package/src/internal/application/check.ts`: the one use case, every rule over every folder.
4. `package/src/index.ts`: the composition root, and all a stranger sees.
5. `package/src/__tests__/index.test.ts`: its proofs, in the test framework of the toolchain.

The folder names are the ones of a brick in Go, under `package/src/`, and the same rule holds their direction. The caller lists the folders, so the module reaches nothing: it has no contract of its application and no `internal/infrastructure`.

## Owns

- What a specification folder must hold, as rules that each answer a finding and its repair.
- The module `@spwn/spec`: its `package.json`, its configuration, its tests.

## Never

- Reading the disk: the caller lists the folders; an adapter would be born with a contract, the day `check` takes a path.
- A rule about source code (format, names, imports): `primitives/quality`.
- A specification of a brick: it lives in that brick's `specs/`.
- A brick of the product: a primitive needs none, and this module installs with no other.

## What is a seed here

- One rule. The kinds and the runner are not here yet.
