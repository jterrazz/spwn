import { FailureError, refused as refusedType } from '@spwn/core/kernel/failure/failure';
import { Mode } from '@spwn/core/kernel/failure/mode';

import { composedOr, told } from '../opening.ts';

// value: the refusal the memory's shape throws as the program composes, its words as the memory declares them.
const unshaped = new Mode({
    code: 'memory.unshaped',
    repair: 'write the print above beside the name of that store in the shape of the memory, which starts every memory fresh',
    type: refusedType,
    when: "a kept store's shape is not the one the shape of the memory names, so the program is not composed",
});

// value: a composition that throws what no brick declared.
function thrown(): unknown {
    return composedOr(() => {
        throw new RangeError('not a failure');
    });
}

describe('opening', () => {
    test('a memory of another shape refuses the start as a declared failure, told with its repair and no trace', () => {
        // Given - a composition that refuses the shape of the memory, as `memory.check` does
        const refused = composedOr(() => {
            throw unshaped.of('findings.cleared: its shape prints d2df2731e6c292f8');
        });

        // Then - the failure itself, told in the sentence of every refusal of the start
        expect([
            refused instanceof FailureError ? refused.mode.code : 'composed',
            refused instanceof FailureError ? told(refused) : '',
        ]).toStrictEqual([
            'memory.unshaped',
            `${unshaped.when}: findings.cleared: its shape prints d2df2731e6c292f8\n  repair: ${unshaped.repair}\n`,
        ]);
    });

    test('a program composed is handed on, and what is no failure is thrown on', () => {
        // Given - a composition that answers, and one that throws what no brick declared
        const composed = composedOr(() => 'core');

        // Then - the core as composed, and the error as thrown
        expect(composed).toBe('core');
        expect(thrown).toThrow('not a failure');
    });
});
