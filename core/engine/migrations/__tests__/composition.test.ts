import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { held as failure } from '../../../kernel/failure/failure.ts';
import { declare, kept, refillable } from '../../../kernel/record/record.ts';
import {
    Document,
    label,
    object,
    optional,
    required,
    string,
} from '../../../kernel/schema/schema.ts';
import { chain, check, print } from '../composition.ts';
import { owed } from '../contract/migrations.ts';

// value: what the oracle printed of its chain and of the probes, by `__legacy__/go/specs/port/memory/driver print`:
// the prints of the two probes `chain_test.go` describes, then each step's number, the stores it names with their
// prints, and its sentence in hexadecimal.
const oracle = readFileSync(join(import.meta.dir, '__fixtures__/oracle.txt'), 'utf8');

const says = required(string(), 'what it says', label);
const since = optional(string(), 'since when', label);

const probe = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says, since }),
});

const moved = new Document({
    address: 'docs/reference/probe.md',
    kind: 'probe',
    root: object('a probe', 'one thing it says', { says, from: since }),
});

function printed(step: ReturnType<typeof chain>[number]): string {
    const shapes = Object.entries(step.shapes)
        .map(([store, shape]) => `${store}=${shape}`)
        .toSorted();
    return `${String(step.number)} ${shapes.join(' ')} ${Buffer.from(step.says).toString('hex')}`;
}

// value: the code of the failure a check threw, empty when it threw none.
function refusal(act: () => void): string {
    try {
        act();
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

describe('composition', () => {
    test("the chain and the print of a shape are the oracle's", () => {
        // Given - the prints of the two probes, and every step of the chain as the oracle prints it
        const lines = [print(probe), print(moved), ...chain().map((one) => printed(one))];

        // Then - each is the oracle's, line for line
        expect(lines.join('\n')).toBe(oracle.trimEnd());
    });

    test('the program is refused at its composition for a kept store the chain does not name', () => {
        // Given - a store the program fills again, and a kept store no step names
        const filled = declare('probe.seen', refillable, probe);
        const unnamed = declare('probe.kept', kept, probe);

        // When - the chain checks each
        const checked = [
            refusal(() => {
                check([filled]);
            }),
            refusal(() => {
                check([unnamed]);
            }),
        ];

        // Then - the first owes no step, and the second is refused as owed
        expect(checked).toStrictEqual(['', owed.code]);
    });
});
