import { cell, plain } from '../ui/view.ts';
import type { View } from '../ui/view.ts';
import { text, yes } from './read.ts';

// value: this Mac's device key as `devices key` says it: the public line alone on the first line, to be copied whole
// to the other Mac's Add a Mac, then its fingerprint, quiet, and whether the key was made now.
export function keyed(document: unknown): View {
    return {
        blocks: [
            {
                kind: 'lines',
                lines: [
                    plain(text(document, 'key')),
                    cell(text(document, 'fingerprint'), 'muted'),
                    ...(yes(document, 'made') ? [cell('made now', 'muted')] : []),
                ],
            },
        ],
    };
}
