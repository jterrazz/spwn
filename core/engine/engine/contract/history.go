package contract

import "spwn.sh/core/kernel/schema"

// value: one history of one machine, as the memory keeps it: the documents it was told to remember, the oldest
// first, each the JSON text the part was handed back.
type Kept struct {
	Documents []string `json:"documents"`
}

// value: the kind a history is written under in the memory.
const HistoryKind = "history"

// value: the description a history is read by: its documents, each a text, under the one line its `History` says
// of what it keeps. What a document holds is the part's, which reads it back.
func History(says string) schema.Document[Kept] {
	return schema.Document[Kept]{Kind: HistoryKind, Address: "core/engine/engine/README.md", Root: schema.Object("a history of a machine", says, func(k *Kept, f *schema.Fields) {
		schema.Required(f, "documents", &k.Documents, schema.List(schema.String()), "the documents it was told to remember, the oldest first", schema.Label)
	})}
}

// value: the description of every history, as the proofs of the described documents hold it; each history says its
// own line in its place.
var Histories = History("The documents a part asked to remember of one machine, the oldest first.")
