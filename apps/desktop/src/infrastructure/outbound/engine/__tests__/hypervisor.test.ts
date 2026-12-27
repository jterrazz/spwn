import { describe, expect, test } from 'vitest';

import type { Hypervisor } from '../../../../application/gateway/engine.ts';
import { lined } from '../fleet/__tests__/bench.ts';
import type { Lined } from '../fleet/__tests__/bench.ts';
import { hypervisorOf } from '../hypervisor.ts';
import type { Heard, Word } from '../watched.ts';

// value: the calls asked of an engine that holds each until a proof tells it what to say.
type Held = {
    readonly call: string;
    readonly input: unknown;
    readonly tell: (heard: Heard) => void;
    readonly word: undefined | Word;
};

function holding(): { readonly asked: Held[]; readonly transport: Lined } {
    const asked: Held[] = [];
    return {
        asked,
        transport: lined((call, input, tell, word) => {
            asked.push({ call, input, tell, word });
            return () => undefined;
        }),
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

// value: what a hypervisor read hears, each answer in its order.
function heardBy(transport: Lined): (Hypervisor | undefined)[] {
    const shown: (Hypervisor | undefined)[] = [];
    hypervisorOf(transport)((one) => {
        shown.push(one);
    });
    return shown;
}

describe('hypervisor', () => {
    test('the hypervisor is asked once by hypervisor.show, with no input and no word, and drawn as the engine read it', () => {
        // Given - an engine that answers Tart, 2.42.0, trusted
        const on = holding();
        const shown = heardBy(on.transport);

        // When - it answers, then answers again
        on.asked[0]?.tell(line({ answer: { name: 'Tart', trust: 'trusted', version: '2.42.0' } }));
        on.asked[0]?.tell(line({ answer: { name: 'Tart', trust: 'untrusted' } }));

        // Then - asked once, a read with nothing carried, its first answer told alone
        expect(on.asked.map(({ call, input, word }) => ({ call, input, word }))).toStrictEqual([
            { call: 'hypervisor.show', input: {}, word: {} },
        ]);
        expect(shown).toStrictEqual([{ name: 'Tart', trust: 'trusted', version: '2.42.0' }]);
    });

    test.each([
        ['nobody at the socket', { at: '/x/engine.sock', kind: 'absent', said: 'no' }],
        ['a refusal', line({ failure: { code: 'engine.unknown-call', when: 'no such call' } })],
        ['a trust no engine says', line({ answer: { name: 'Tart', trust: 'yes' } })],
        [
            'a version that is no version',
            line({ answer: { name: 'Tart', trust: 'trusted', version: '<b>2</b>' } }),
        ],
        ['no name', line({ answer: { trust: 'trusted' } })],
        ['an answer that is no document', line({ answer: 'Tart' })],
    ] as const)(
        'a hypervisor the desktop cannot read is none, never a guess: %s',
        (_case, heard) => {
            // Given - an engine that answers as the case says
            const on = holding();
            const shown = heardBy(on.transport);

            // When - it answers
            on.asked[0]?.tell(heard);

            // Then - no hypervisor is drawn from it
            expect(shown).toStrictEqual([undefined]);
        },
    );
});
