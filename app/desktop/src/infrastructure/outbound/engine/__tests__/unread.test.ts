import { describe, expect, test } from 'vitest';

import { nextEngine } from '../engine.ts';
import { lined } from '../fleet/__tests__/bench.ts';
import type { Lined } from '../fleet/__tests__/bench.ts';
import type { Heard, Timer } from '../watched.ts';

// value: an engine whose every call is held until a proof tells it what to say, on a clock that never moves.
function held(): { readonly tells: ((heard: Heard) => void)[]; readonly transport: Lined } {
    const tells: ((heard: Heard) => void)[] = [];
    return {
        tells,
        transport: lined((_call, _input, tell) => {
            tells.push(tell);
            return () => undefined;
        }),
    };
}

const still: Timer = { after: () => () => undefined };

describe('unread', () => {
    test('a tree no engine answers says there is no engine, never the words of the system that found no socket', () => {
        // Given - a navigation followed while nobody answers at the socket
        const on = held();
        const trees: unknown[] = [];
        nextEngine(on.transport, still, 'Spwn').navigate((tree) => {
            trees.push(tree);
        });

        // When - the socket is not there
        on.tells[0]?.({
            at: '/Users/you/.local/state/spwn-next/engine.sock',
            kind: 'absent',
            said: 'No such file or directory (os error 2)',
        });

        // Then - the group of machines is said not read, as no engine answers
        expect(trees).toStrictEqual([
            {
                agent: [],
                machine: [{ entries: [], title: 'Machines', unread: { why: 'no engine answers' } }],
                os: [],
            },
        ]);
    });
});
