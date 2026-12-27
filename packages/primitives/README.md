# packages/primitives

Bricks that stand alone, each needing the kernel and no other brick.

| Unit                         | What a caller supplies                                                  |
| ---------------------------- | ----------------------------------------------------------------------- |
| [Journal](journal/README.md) | A shelf and a clock                                                     |
| [Library](library/README.md) | Built-in files, local paths and the services that manage shared sources |
| [Quality](quality/README.md) | A tree, rules and the families they belong to                           |

## Owns

- Independent pieces of behavior with their own contracts and proofs.
- The [zone](zone.yaml) that limits which product dependencies they may import.

## Never

- Chooses which pieces the program needs. See [the assembly](../../apps/engine/program.ts).
- Imports another primitive. Join primitives at the caller.
- Depends on the [extension API](../core/extension/README.md) or
  defines a [core concept](../core/README.md) such as a machine.
- Owns a shared [visual component or color](../ui/README.md) or
  a named item from the [store](../../store/README.md).

The board, flow, specification and design system in
[the product declaration](../../product.yaml) remain drafts.
