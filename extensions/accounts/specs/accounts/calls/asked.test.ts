import { background, given, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/core/engine/extensiontest/systems';
import { accounts } from '@spwn/extensions/accounts';

const gh = ['gh', 'api', 'user', '--jq', '.login'] as const;
const npm = ['npm', 'whoami', '--logs-max=0'] as const;
const minute = 60_000;

// value: a machine whose clock the proof moves, the times its services were asked who is signed in, and the readings
// of its needs, each one every five minutes.
function clocked(): {
    readonly asks: () => number;
    readonly machine: Machine;
    readonly readings: (count: number) => Promise<readonly string[]>;
} {
    const held = accounts();
    const at = { now: Date.parse('2026-12-01T08:00:00Z') };
    const machine = newMachine('dev', held)
        .answer('ada\n', 0, ...gh)
        .answer('ada\n', 0, ...npm)
        .answer('', 0, 'gh', 'auth', 'login', '--web');
    Object.assign(machine, { now: () => new Date(at.now).toISOString() });
    const readings = async (count: number): Promise<readonly string[]> => {
        let said: readonly string[] = [];
        for (let one = 0; one < count; one += 1) {
            const found = await held.checks?.[0]?.read(given(background()), machine);
            said = (found ?? []).map((each) => each.says);
            at.now += 5 * minute;
        }
        return said;
    };
    const asks = (): number =>
        machine.ran.filter((one) => one === gh.join(' ') || one === npm.join(' ')).length;
    return { asks, machine, readings };
}

describe('asked', () => {
    afterEach(settled);

    test('a day of needs readings asks each service six times, not at every reading', async () => {
        // Given - a machine signed in to GitHub and npm
        const { asks, readings } = clocked();

        // When - its needs are read each five minutes for a day
        await readings(288);

        // Then - each of the two services was asked every four hours
        expect(asks()).toBe(12);
    });

    test('a sign-in that ended is a need within four hours, and is asked again at each reading until it works', async () => {
        // Given - a sign-in GitHub refuses just after it was read
        const { asks, machine, readings } = clocked();
        await readings(1);
        machine.answer('HTTP 401: Bad credentials\n', 1, ...gh);

        // When - the needs are read for four hours, once more, and twice after the person signed in again
        const before = await readings(47);
        const ended = await readings(1);
        machine.answer('ada\n', 0, ...gh);
        const after = await readings(2);

        // Then - the need came at four hours and left at the first reading after, and nothing else was asked
        expect([before, ended, after]).toStrictEqual([
            [],
            ['the sign-in to GitHub has expired'],
            [],
        ]);
        expect(asks()).toBe(5);
    });

    test('the accounts page always asks, and a sign-out has the next reading ask again', async () => {
        // Given - a machine read once
        const { asks, machine, readings } = clocked();
        machine.answer('', 0, 'gh', 'auth', 'logout');
        await readings(1);

        // When - its accounts are listed, its needs read, GitHub signed out, and its needs read again
        await machine.command('accounts', 'list', '--on', 'dev');
        const listed = asks();
        await readings(1);
        const held = asks();
        await machine.command('accounts', 'sign-out', '--on', 'dev', 'gh', '--yes');
        const out = asks();
        await readings(1);

        // Then - the list asked both, the reading after it none, and the one after the sign-out GitHub alone
        expect([listed, held, asks() - out]).toStrictEqual([4, 4, 1]);
    });
});
