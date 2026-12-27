# generator

What is generated from the declarations of a brick: its skill, its reference page, and, from the description of a document, its JSON Schema and the keys of its page.

## Owns

- [Tables](generator.ts), [reference text](reference.ts) and [skill text](skill.ts)
  derived from declarations.
- [JSON Schema](schema.ts) and [page keys](keys.ts) from the shape of a document.

## Never

- Chooses which documents ship or where to write them.
- Adds fields that were absent from the source description.

The [surface generator](../../../../specs/architecture/surface/__setup__/generate.ts)
selects the outputs of `make generate`. Check the [examples](__tests__/) when changing
how a declaration is rendered.
