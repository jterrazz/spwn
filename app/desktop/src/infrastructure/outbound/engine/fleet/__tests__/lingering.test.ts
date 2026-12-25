import { describe, expect, test } from 'vitest';

import type { Pending } from '../../../../../application/fleet/read.ts';
import { actsOf } from '../../watched.ts';
import { engineFleet } from '../fleet.ts';
import { clock, FLEET, heard, holding, last, line, valueOf } from './bench.ts';

const signins = (state: string) =>
    line({ answer: { signins: [{ label: 'npm', provider: 'npm', state, who: '' }] } });

// value: a window that shows the accounts of a machine, and left a sign-in that still runs there.
function leftOne() {
    const engine = holding();
    const timer = clock();
    const turns = new Set<(visible: boolean) => void>();
    const visibility = {
        current: () => true,
        listen: (changed: (visible: boolean) => void) => {
            turns.add(changed);
            return () => {
                turns.delete(changed);
            };
        },
    };
    const fleet = engineFleet({ acts: actsOf(), timer, transport: engine.transport, visibility });
    heard(fleet.devices);
    engine.of('machines.list')[0]?.tell(line({ answer: FLEET }));
    const reads = heard(fleet.accounts('m1'));
    const waits: (Pending | undefined)[] = [];
    fleet.waiting?.((read) => {
        waits.push(read);
    });
    const lists = () => engine.of('accounts.list');
    const answer = (state: string) => {
        lists().at(-1)?.tell(signins(state));
    };
    answer('signed-out');
    const call = { name: 'accounts.sign-in', inputs: { account: 'npm', on: 'm1' } };
    const run = fleet.run(call, { kind: 'yes' });
    timer.pass(32_000);
    waits.at(-1)?.leave?.();
    return {
        answer,
        lists,
        reads,
        run,
        timer,
        turn: (visible: boolean) => {
            for (const one of turns) {
                one(visible);
            }
        },
    };
}

describe('lingering', () => {
    test('a sign-in that was left and ends later is shown after a little while', async () => {
        // Given - the accounts read at once, npm still signed out, then nothing pressed
        const { answer, lists, reads, run, timer } = leftOne();
        await run;
        answer('signed-out');
        const before = lists().length;
        timer.pass(30_000);
        const after = lists().length;
        answer('signed-in');

        // Then - one more question, and what became of it
        expect(after - before).toBe(1);
        expect(valueOf(last(reads))).toMatchObject([{ id: 'npm', signedIn: true }]);
    });

    test('a return to the window reads the accounts again, until it is too late', async () => {
        // Given - a sign-in left, whose first later read is over
        const { answer, lists, reads, run, timer, turn } = leftOne();
        await run;
        answer('signed-out');
        timer.pass(30_000);
        answer('signed-out');
        turn(false);
        turn(true);
        answer('signed-in');
        const shown = valueOf(last(reads));
        const before = lists().length;
        timer.pass(600_000);
        turn(false);
        turn(true);
        const away = lists().length;

        // Then - shown at the return, and nothing is asked once the wait is over
        expect(shown).toMatchObject([{ id: 'npm', signedIn: true }]);
        expect(away).toBe(before);
    });
});
