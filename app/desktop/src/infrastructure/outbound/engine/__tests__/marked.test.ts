import { describe, expect, test } from 'vitest';

import type { Marking } from '../../../../application/gateway/engine.ts';
import { markedOf } from '../marked.ts';
import type { Heard, Transport, Word } from '../watched.ts';

type Held = {
    readonly call: string;
    readonly input: unknown;
    readonly tell: (heard: Heard) => void;
    readonly word: undefined | Word;
};

function holding(): { readonly asked: Held[]; readonly transport: Transport } {
    const asked: Held[] = [];
    return {
        asked,
        transport: (call, input, tell, word) => {
            asked.push({ call, input, tell, word });
            return () => undefined;
        },
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

function heardBy(transport: Transport): (Marking | undefined)[] {
    const heard: (Marking | undefined)[] = [];
    markedOf(transport)((marking) => {
        heard.push(marking);
    });
    return heard;
}

// value: the refusal of the marker as the engine carries it, its sentence and repair as `machine.unmarked` says them.
const UNMARKED = {
    code: 'machine.unmarked',
    repair: 'make the file ~/.config/spwn-next/own-machines in the account whose engine may run machines of its own',
    subject: '~/.config/spwn-next/own-machines',
    type: 'refused',
    when: 'the engine runs machines of its own, on its own tart, only in an account whose owner made the file ~/.config/spwn-next/own-machines, and this home holds none, so nothing of the hypervisor was composed',
};

describe('marked', () => {
    test('whether this account holds the marker is asked once by machines.list, a read with no input and no word (R7)', () => {
        // Given - the engine path
        const on = holding();

        // When - the marker is read
        heardBy(on.transport);

        // Then - one read of the machines, carrying nothing
        expect(on.asked.map(({ call, input, word }) => [call, input, word])).toStrictEqual([
            ['machines.list', {}, {}],
        ]);
    });

    test.each([
        ['refused by the marker itself', { failure: UNMARKED }],
        [
            'refused by a failure that holds the marker',
            {
                failure: {
                    code: 'machine.host-failed',
                    holds: UNMARKED,
                    type: 'failed',
                    when: 'the host could not answer',
                },
            },
        ],
    ] as const)(
        'a refusal whose code is machine.unmarked says the account is not set up, in the engine’s sentence: %s',
        (_case, told) => {
            // Given - an engine that refuses the machines as the case says
            const on = holding();
            const heard = heardBy(on.transport);

            // When - it answers
            on.asked[0]?.tell(line(told));

            // Then - not set up, with the sentence of the marker
            expect(heard).toStrictEqual([{ state: 'unmarked', why: UNMARKED.when }]);
        },
    );

    test.each([
        [
            'a refusal of another code, whatever its words say of the marker',
            line({ failure: { ...UNMARKED, code: 'machine.host-failed' } }),
            undefined,
        ],
        ['nobody at the socket', { at: '/x/engine.sock', kind: 'absent', said: 'no' }, undefined],
        [
            'the machines listed',
            line({ answer: { machines: [{ kind: 'this-mac', name: 'This Mac' }] } }),
            { state: 'marked' },
        ],
    ] as const)('anything else is keyed on the code alone: %s', (_case, told, said) => {
        // Given - an engine that answers as the case says
        const on = holding();
        const heard = heardBy(on.transport);

        // When - it answers
        on.asked[0]?.tell(told);

        // Then - set up only on a list, nothing read on any other refusal
        expect(heard).toStrictEqual([said]);
    });
});
