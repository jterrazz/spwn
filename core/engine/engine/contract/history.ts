import { Document, label, list, object, required, string } from '../../../kernel/schema/schema.ts';

// value: one history of one machine, as the memory keeps it: the documents it was told to remember, the oldest
// first, each the JSON text the part was handed back.
export type Kept = { readonly documents: readonly string[] };

// value: the kind a history is written under in the memory.
export const historyKind = 'history';

// value: the description a history is read by: its documents, each a text, under the one line its `History` says
// of what it keeps. What a document holds is the part's, which reads it back.
export function history(says: string): Document<Kept> {
    return new Document({
        address: 'core/engine/engine/README.md',
        kind: historyKind,
        root: object('a history of a machine', says, {
            documents: required(
                list(string()),
                'the documents it was told to remember, the oldest first',
                label,
            ),
        }),
    });
}
