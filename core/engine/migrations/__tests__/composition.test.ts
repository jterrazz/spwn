import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    Document,
    label,
    object,
    optional,
    required,
    string,
} from '../../../kernel/schema/schema.ts';
import { chain, print } from '../composition.ts';

// value: what the oracle printed of its chain and of the probes, by `__legacy__/go/specs/port/memory/driver print`:
// the prints of the two probes `chain_test.go` describes, then each step's number, the stores it names with their
// prints, and its sentence in hexadecimal.
const oracle = readFileSync(join(import.meta.dir, '__fixtures__', 'oracle.txt'), 'utf8');

function described(says: string, since: string): Document<unknown> {
    return new Document({
        address: 'docs/reference/probe.md',
        kind: 'probe',
        root: object('a probe', 'one thing it says', {
            [says]: required(string(), 'what it says', label),
            [since]: optional(string(), 'since when', label),
        }),
    }) as Document<unknown>;
}

describe('migrations', () => {
    test("the chain and the print of a shape are the oracle's", () => {
        // Given - the prints of the two probes, and every step of the chain as the oracle prints it
        const prints = [print(described('says', 'since')), print(described('says', 'from'))];
        const steps = chain().map((step) => {
            const shapes = Object.entries(step.shapes)
                .map(([store, printed]) => `${store}=${printed}`)
                .toSorted();
            return `${String(step.number)} ${shapes.join(' ')} ${Buffer.from(step.says).toString('hex')}`;
        });

        // Then - each is the oracle's, line for line
        expect([...prints, ...steps].join('\n')).toBe(oracle.trimEnd());
    });
});
