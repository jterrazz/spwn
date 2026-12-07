# schema

A document described once: its strict reading, every refusal with its place, and the list of what is supported.

A file a person writes is described in one place, with the combinators of this brick, and everything else is derived from that description: the reading, the sentences of its refusals, its page, its JSON Schema, and the table of what it owes as proofs.

```go
var Document = schema.Document[Manifest]{Kind: "plugin", Address: "docs/reference/plugin-manifest.md", Root: schema.Object("a plugin", "…",
    func(m *Manifest, f *schema.Fields) {
        schema.Required(f, "summary", &m.Summary, filled, "One sentence, which the store shows.", schema.Label)
    },
)}
```

```text
zed.yaml:3:1: `sumary` is no key of a plugin; the nearest is `summary`
zed.yaml:8:11: the method 1 of its app has the ways [cask bun], and a method has exactly one of [apt cask formula bun script path]
every key it reads: docs/reference/plugin-manifest.md
```

## Read it in five minutes

1. `schema.go`: the combinators, and `Document`, which judges the kind first and then every key.
2. `node.go`: the strict reading of the bytes into a tree that knows each line and column, and `Refusal`.
3. `shape.go`: the description as data, `Property`, what each property owes, and `Exercises`, which holds a case to its claim.
4. `diff.go`: `Diff`, every difference two descriptions hold, a variant added or removed among them, each said for a document of either side, and `Report`, the change report.
5. `closed.go`: `Closed`, a closed list of the wire that reflection cannot read: `WordsOf` a named text, `VariantsOf` an interface, each variant's word read from its own JSON, and `OpenText`.
6. `generate.go`: `Generate`, a document the description allows, chosen by a seed; `Print`, its one printed form; `Mutations`, the same document with one thing wrong for each refusal a property owes; and `Generated`, which holds all of them to the reading.
7. `proof.go`: `Bites`, which holds a run on a system to the `effect` a case claims: green on the case's document, red once the property is taken out, red again once each word or yes-or-no written there is swapped.

## Owns

- The closed set of types a document is described with: text, yes or no, a word of a list, a list, an object, a key that may be absent, keys of which exactly one is written, a rule across keys.
- The strict reading: one document a file, no anchor, no alias, no merge key, no key written twice, and a key that is not described is refused with the nearest one.
- A refusal: its file, its line, its column, its path, its sentence, the nearest name and the page of the document; and every refusal of a file answered at once.
- The list of properties of a document, each with the proofs it owes.
- The bite of a proof on a system: a run that stays green once the property is taken out, or once its word is swapped, proves nothing.
- What comes free from a description: generated documents that are read whole, a print that reads back the same, and a mutation for each refusal a property owes, refused at that property under that rule. A rule across keys, a retired key and a proof on a system are written by a person.
- The difference of two descriptions: what a document can write that changed, never a sentence, a noun or an order, each change said for a document written before and one written after, and the change report that lists them.
- `Retired`: the words a key that is gone is refused with.
- `Sentences`: a document's own words for a refusal, asked of a `Fault`, where it keeps the sentences it had before it was described.

## Never

- A number of format: a file says its `kind`, and one shape per kind is read.
- A rewrite of a file: what no longer fits is refused in a sentence that says what to change by hand.
- A second name for a key: a field bound by two keys panics when it is described.
- A value read under a retired key: `Retired` takes no field and no type, and a document that binds a key it retires panics.
- A retired key among the live ones: the hints of a document are one list in a `retired.go` beside its description, and a rule refuses `schema.Retired` anywhere else.
- A file opened: it reads bytes it is handed, and whoever holds the file names it.
- A combinator no document uses: a number, a map and a tagged union arrive with the first document that needs one.
- A rule about one document: each stays with the unit that owns the document, written with `Rule`.
