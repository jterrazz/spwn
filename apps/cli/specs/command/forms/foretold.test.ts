import { realKernel } from '@spwn/core/engine/system';
import { declared } from '@spwn/engine/declared';
import { describe, expect, test } from 'vitest';

import { person, pipe, write } from '../../../infrastructure/outbound/terminal/terminal.ts';
import type { Reader } from '../../../infrastructure/outbound/terminal/terminal.ts';
import { present } from '../../../presentation/presenter/presenters.ts';

const kernel = realKernel(() => {
    throw new Error('the proof ends no process');
});

// value: every call of the program that takes `--plan`, read from the program itself.
const planning = declared(kernel)
    .filter((one) => one.meta().plans)
    .map((one) => one.meta().name);

const plan = {
    steps: ['Stop Work (dev), its disk kept', 'Boot Work (dev) behind this Mac'],
    writes: ['machine.machines/dev'],
};

function said(call: string, document: unknown, reader: Reader = pipe): string {
    const view = present(call, document);
    return view === undefined ? 'undrawn' : write(reader, view);
}

// invariant: a plan is read as a plan whatever the call it was asked of: every step, the name of what it acts on, and
// what it writes, never the empty fields of the answer the call gives once it ran.
describe('foretold', () => {
    test('the calls that take --plan are read from the program', () => {
        // Given - the calls the program declares with a plan
        // Then - the ones with a presenter of their own answer are among them
        expect(planning).toStrictEqual(
            expect.arrayContaining(['machines.create', 'machines.edit', 'machines.stop']),
        );
    });

    test.each(planning)('the plan of %s is drawn whole', (call) => {
        // Given - one plan, and a person's form of it
        const drawn = said(call, plan, person);

        // Then - a pipe and a person read every step and every write, and a digest beside is no word of it
        expect(said(call, { ...plan, digest: '0123456789abcdef' })).toBe(said(call, plan));
        expect(said(call, plan)).toBe(
            'steps\nStop Work (dev), its disk kept\nBoot Work (dev) behind this Mac\nwrites\nmachine.machines/dev\n',
        );
        expect([...plan.steps, ...plan.writes].filter((one) => !drawn.includes(one))).toStrictEqual(
            [],
        );
    });

    test.each(planning)('a plan of %s with nothing to do is never blank', (call) => {
        // Given - a plan of two empty lists
        const nothing = { steps: [], writes: [] };

        // Then - each says it is empty
        expect(said(call, nothing)).toBe('steps\nnone\nwrites\nnone\n');
    });
});
