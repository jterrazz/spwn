import { describe, expect, test } from 'vitest';

import type { Permissions } from '../../../../application/gateway/shell.ts';
import { factsOf } from '../facts.ts';
import { ABSENT, changed, clock, holding, line } from '../fleet/__tests__/bench.ts';
import { meetingsOf } from '../met.ts';
import { tellerOf } from '../told.ts';

const READ: Permissions = {
    'local-network': 'untried',
    login: 'granted',
    notifications: 'granted',
    'touch-id': 'unavailable',
};
const WANTED = { call: 'permissions.list', input: {}, what: 'permissions' };
const ANSWERED = line({ answer: {} });

// value: a window whose page follows the permissions, what tells the engine of them, and each telling it was sent.
function opened() {
    const [engine, timer, meets] = [holding(), clock(), meetingsOf()];
    factsOf({ meets, timer, transport: engine.transport })(WANTED)(() => undefined);
    const tellings = () => engine.of('permissions.tell');
    return {
        // value: the watch of the window is cut, or found no engine, and the window tries again.
        cut: async () => {
            await Promise.resolve();
            engine.of('facts.watch').at(-1)?.tell(ABSENT);
            timer.pass(4000);
        },
        // value: the engine of that run says its first word to the watch.
        meets: async (epoch: string) => {
            await changed(engine, 'permissions.list', { answer: {} }, { epoch });
        },
        tell: tellerOf(engine.transport, meets),
        tellings,
    };
}

describe('told', () => {
    test('an engine that was not there at the opening is told once it answers', async () => {
        // Given - a window that opened before its engine, whose telling found nobody
        const { cut, meets, tell, tellings } = opened();
        tell(READ);
        tellings()[0]?.tell(ABSENT);
        await cut();
        const before = tellings().length;

        // When - the engine answers the watch of the window
        await meets('e1');
        tellings()[1]?.tell(ANSWERED);

        // Then - it is told what the window read, the same as the first time
        const [first, second] = tellings().map(({ input }) => input);
        expect([before, tellings().length]).toStrictEqual([1, 2]);
        expect(first).toMatchObject({ login: 'granted', notifications: 'granted' });
        expect(second).toStrictEqual(first);
    });

    test('a telling that ends unheard once the engine was met is told once more, and no other', async () => {
        // Given - a telling still held as the engine answers the watch
        const { meets, tell, tellings } = opened();
        tell(READ);
        await meets('e1');
        const before = tellings().length;

        // When - the engine drops it, then drops the next
        tellings()[0]?.tell({ kind: 'lost', said: 'cut' });
        tellings()[1]?.tell({ kind: 'lost', said: 'cut' });

        // Then - one more was sent, and nothing repeats it
        expect([before, tellings().length]).toStrictEqual([1, 2]);
    });

    test('an engine started again is told again, and one that only came back is not', async () => {
        // Given - an engine told once
        const { cut, meets, tell, tellings } = opened();
        tell(READ);
        tellings()[0]?.tell(ANSWERED);
        await meets('e1');
        const told = [tellings().length];

        // When - the watch is cut and the same engine comes back, then another run of it
        for (const epoch of ['e1', 'e2']) {
            await cut();
            await meets(epoch);
            told.push(tellings().length);
        }
        tellings()[1]?.tell(ANSWERED);

        // Then - only the other run, which holds nothing of the first, was told again
        expect(told).toStrictEqual([1, 1, 2]);
    });
});
