import { plain } from '../ui/view.ts';
import type { View } from '../ui/view.ts';
import { list, text } from './read.ts';

// invariant: the memory is printed as the sorted text its call promises: one line per document, its store, its key,
// then the document as the store keeps it, in the order the engine answered them, and never as JSON escaped again.
export function dumped(document: unknown): View {
    const lines = list(document, 'rows').map((row) =>
        plain(`${text(row, 'store')}\t${text(row, 'key')}\t${text(row, 'document')}`),
    );
    return { blocks: [{ kind: 'lines', lines }] };
}
