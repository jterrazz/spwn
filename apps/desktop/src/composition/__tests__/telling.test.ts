import { describe, expect, test } from 'vitest';

import type { Granting, Permissions, Reached, Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { telling } from '../telling.ts';

// value: a shell of a process that holds a login item, on, which a press turns unless `refused` says why not.
function holding(refused?: string): Shell {
    let held: Granting = 'granted';
    return {
        allow: () => undefined,
        app: 'Spwn',
        drawn: () => undefined,
        keep: () => undefined,
        kept: () => undefined,
        login: async (on) => {
            await Promise.resolve();
            if (refused !== undefined) {
                return { state: 'refused', why: refused };
            }
            held = on ? 'granted' : 'not-asked';
            return { login: held, state: 'switched' };
        },
        network: {
            last: () => 'allowed',
            open: () => undefined,
            reach: async () => await Promise.resolve('allowed'),
        },
        permissions: async () =>
            await Promise.resolve({
                login: held,
                notifications: 'denied',
                'touch-id': 'unavailable',
            }),
        system: 'macos',
    };
}

// value: a wait that is over at once, so a loop of reads runs to its end inside the work.
const soon = (_: number, then: () => void): (() => void) => {
    then();
    return () => undefined;
};

describe('telling', () => {
    test('a press of Open at login has the engine told at once what macOS then holds, with no return to the front', async () => {
        // Given - a window over a login item that is on
        const told: Permissions[] = [];
        const work = working(() => undefined);
        const shell = telling(
            holding(),
            work,
            (read) => {
                told.push(read);
            },
            soon,
        );

        // When - it is turned off
        const answered = await shell.login?.(false);
        await work.settled();

        // Then - the press answers as before, and the engine was told once, the other permissions beside it
        expect(answered).toStrictEqual({ login: 'not-asked', state: 'switched' });
        expect(told).toStrictEqual([
            {
                'local-network': 'allowed',
                login: 'not-asked',
                notifications: 'denied',
                'touch-id': 'unavailable',
            },
        ]);
    });

    test('a press macOS refuses has the engine told what still stands', async () => {
        // Given - a login item macOS does not let go
        const told: Granting[] = [];
        const work = working(() => undefined);
        const shell = telling(
            holding('not allowed'),
            work,
            (read) => {
                told.push(read.login);
            },
            soon,
        );

        // When - it is turned off
        const answered = await shell.login?.(false);
        await work.settled();

        // Then - the refusal is answered, and the engine keeps it granted
        expect(answered).toStrictEqual({ state: 'refused', why: 'not allowed' });
        expect(told).toStrictEqual(['granted']);
    });

    test.each([
        ['another word than before', 'refused-or-unreachable', ['refused-or-unreachable']],
        ['what was known', 'untried', []],
    ] as const)('a press of Local Network that finds %s', async (_, found, heard) => {
        // Given - a window whose Local Network was not asked yet
        const told: string[] = [];
        const work = working(() => undefined);
        let last: Reached = 'untried';
        const network = {
            last: () => last,
            open: () => undefined,
            reach: async () => {
                await Promise.resolve();
                last = found;
                return last;
            },
        };
        const shell = telling(
            { ...holding(), network },
            work,
            (read) => {
                told.push(read['local-network']);
            },
            soon,
        );

        // When - it is asked
        const answered = await shell.network?.reach();
        await work.settled();

        // Then - the press answers as before, and the engine is told at once only what changed
        expect(answered).toBe(found);
        expect(told).toStrictEqual(heard);
    });

    test('an Allow of the notifications asks macOS once, and has the engine told only once the owner answered', async () => {
        // Given - a macOS whose prompt is up for two reads, then allowed
        const told: Permissions[] = [];
        const work = working(() => undefined);
        const answers: Granting[] = ['not-asked', 'not-asked', 'granted'];
        let asks = 0;
        const shell = telling(
            {
                ...holding(),
                allow: () => {
                    asks += 1;
                },
                permissions: async () =>
                    await Promise.resolve({
                        login: 'granted',
                        notifications: answers.shift() ?? 'denied',
                        'touch-id': 'unavailable',
                    }),
            },
            work,
            (read) => {
                told.push(read);
            },
            soon,
        );

        // When - Allow is pressed
        shell.notify?.();
        await work.settled();

        // Then - one ask of macOS, and one word to the engine, the last answer
        expect(asks).toBe(1);
        expect(told.map((read) => read.notifications)).toStrictEqual(['granted']);
        expect(answers).toStrictEqual([]);
    });

    test('a shell with no login item is the one handed', () => {
        // Given - a shell of a process that holds none
        const { login: _, ...bare } = holding();

        // Then - nothing is put around it
        expect(
            telling(
                bare,
                working(() => undefined),
                () => undefined,
                soon,
            ),
        ).toBe(bare);
    });
});
