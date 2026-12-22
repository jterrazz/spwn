import { describe, expect, test } from 'vitest';

import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { lined } from '../../infrastructure/outbound/engine/fleet/__tests__/bench.ts';
import { ANSWERED_TRIES, answering } from '../answered.ts';
import { stepsOn } from '../launch.ts';

// value: a shell whose read says the notifications not asked until its read `answeredAt`, granted from then on, and
// value: which counts its Allows and its reads.
function answeringAt(answeredAt: number): {
    readonly allowed: () => number;
    readonly reads: () => number;
    readonly shell: Shell;
} {
    let reads = 0;
    let allowed = 0;
    return {
        allowed: () => allowed,
        reads: () => reads,
        shell: {
            app: 'Spwn',
            allow: () => {
                allowed += 1;
            },
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            network: {
                last: () => 'untried',
                open: () => undefined,
                reach: async () => await Promise.resolve('allowed'),
            },
            permissions: async () => {
                reads += 1;
                return await Promise.resolve({
                    login: 'granted',
                    notifications: reads >= answeredAt ? 'granted' : 'not-asked',
                    'touch-id': 'granted',
                });
            },
            system: 'macos',
        },
    };
}

describe('answered', () => {
    test('after Allow, the step Notifications turns granted once macOS says the owner answered, the window never back to the front (plan amendment 193 (1))', async () => {
        // Given - a release whose shell says the notifications granted from its fifth read, the launch's among them, and a timer that runs at once
        const { allowed, shell } = answeringAt(5);
        let waits = 0;
        const work = working(() => undefined);
        const engine = stepsOn({
            after: (_ms, then) => {
                waits += 1;
                then();
                return () => undefined;
            },
            shell,
            transport: lined(() => () => undefined),
            work,
        });
        let badge: unknown;
        engine.read('around/guide/notifications', {}, (answer) => {
            const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
            badge = walk?.kind === 'steps' ? walk.on.badge : undefined;
        });
        await work.settled();
        const before = badge;

        // When - the owner presses Ask, and answers macOS's prompt while the window waits
        await engine.act({
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Notifications',
        });
        for (let turn = 0; turn < 8; turn += 1) {
            await work.settled();
        }

        // Then - asked once, read again until macOS said it, then drawn granted, and no wait after
        expect([before, badge, allowed(), waits]).toStrictEqual([
            { text: 'Not asked', tone: 'plain' },
            { text: 'Granted', tone: 'ok' },
            1,
            3,
        ]);
    });

    test('after Allow, a prompt never answered is read no more past its bound, and the step still says Not asked', async () => {
        // Given - a release whose shell never says the notifications answered, and a timer that runs at once
        const { reads, shell } = answeringAt(Number.POSITIVE_INFINITY);
        let waits = 0;
        const work = working(() => undefined);
        const engine = stepsOn({
            after: (_ms, then) => {
                waits += 1;
                then();
                return () => undefined;
            },
            shell,
            transport: lined(() => () => undefined),
            work,
        });
        let badge: unknown;
        engine.read('around/guide/notifications', {}, (answer) => {
            const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
            badge = walk?.kind === 'steps' ? walk.on.badge : undefined;
        });
        await work.settled();

        // When - the owner presses Ask and never answers
        await engine.act({
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Notifications',
        });
        for (let turn = 0; turn < 200; turn += 1) {
            await work.settled();
        }

        // Then - the launch's read and the page's, two minutes of reads at one a second, then none, and the step says what macOS says
        expect([waits, reads(), badge]).toStrictEqual([
            ANSWERED_TRIES,
            ANSWERED_TRIES + 2,
            { text: 'Not asked', tone: 'plain' },
        ]);
    });

    test('a second Allow while the window still waits starts no second loop of reads (GUIDE-FIX finding 7)', async () => {
        // Given - a release whose shell never says the notifications answered, and a timer that runs at once
        const { allowed, shell } = answeringAt(Number.POSITIVE_INFINITY);
        let waits = 0;
        const work = working(() => undefined);
        const engine = stepsOn({
            after: (_ms, then) => {
                waits += 1;
                then();
                return () => undefined;
            },
            shell,
            transport: lined(() => () => undefined),
            work,
        });
        engine.read('around/guide/notifications', {}, () => undefined);
        await work.settled();
        const allow = {
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Notifications',
        } as const;

        // When - the owner presses Allow, then again before the first loop ended
        await engine.act(allow);
        await engine.act(allow);
        for (let turn = 0; turn < 300; turn += 1) {
            await work.settled();
        }

        // Then - macOS was asked each time, but one loop alone read it, to its bound
        expect([allowed(), waits]).toStrictEqual([2, ANSWERED_TRIES]);
    });

    test('the permissions are read and told the engine by permissions.tell at launch, whatever page is open, in its words and with no word of the owner (plan amendment 195 (b), GUIDE-FIX-C finding 2)', async () => {
        // Given - a shell that reads Open at login denied, Notifications not asked, no Touch ID, Local Network allowed
        const told: unknown[] = [];
        const work = working(() => undefined);
        const shell: Shell = {
            ...answeringAt(Number.POSITIVE_INFINITY).shell,
            network: {
                last: () => 'allowed',
                open: () => undefined,
                reach: async () => await Promise.resolve('allowed'),
            },
            permissions: async () =>
                await Promise.resolve({
                    login: 'denied',
                    notifications: 'not-asked',
                    'touch-id': 'unavailable',
                }),
        };
        stepsOn({
            after: () => () => undefined,
            shell,
            transport: lined((call, input, _heard, word) => {
                if (call === 'permissions.tell') {
                    told.push({ input, word });
                }
                return () => undefined;
            }),
            work,
        });

        // When - the window launched, and no page that draws the permissions was ever read
        await work.settled();

        // Then - the engine was told once, each permission and Local Network in the engine's word, and no word carried
        expect(told).toStrictEqual([
            {
                input: {
                    'local-network': 'granted',
                    login: 'missing',
                    notifications: 'not-asked',
                    'touch-id': 'not-read',
                },
                word: undefined,
            },
        ]);
    });

    test('the window reads the permissions and tells the engine again at each focus, with no page open (GUIDE-FIX-C finding 2)', async () => {
        // Given - a release over a shell that hands the window's returns to the front, and a transport that keeps each call
        const returns = new Set<() => void>();
        const told: string[] = [];
        const shell: Shell = {
            ...answeringAt(Number.POSITIVE_INFINITY).shell,
            focused: (heard) => {
                returns.add(heard);
                return () => {
                    returns.delete(heard);
                };
            },
        };
        const work = working(() => undefined);
        stepsOn({
            after: () => () => undefined,
            shell,
            transport: lined((call) => {
                told.push(call);
                return () => undefined;
            }),
            work,
        });
        await work.settled();
        const launching = [...told];

        // When - the window comes back to the front twice, and no page was ever read
        for (let focus = 0; focus < 2; focus += 1) {
            for (const heard of returns) {
                heard();
            }
            await work.settled();
        }

        // Then - the engine was told at launch, then once more at each focus
        expect([launching, told]).toStrictEqual([
            ['permissions.tell'],
            ['permissions.tell', 'permissions.tell', 'permissions.tell'],
        ]);
    });

    test('an unread notification sample does not settle the prompt', async () => {
        // Given - the system times out once before answering the banner
        const work = working(() => undefined);
        const samples = ['not-asked', 'unread', 'granted'] as const;
        let reads = 0;
        const ask = answering(
            async () => ({
                login: 'granted',
                'touch-id': 'granted',
                notifications: samples[reads++] ?? 'granted',
            }),
            work,
            (_ms, then) => {
                then();
                return () => undefined;
            },
        );
        let result = 0;
        ask(() => {
            result = reads;
        });
        for (let turn = 0; turn < 5; turn += 1) {
            await work.settled();
        }

        // Then - only the third sample is an answer
        expect(result).toBe(3);
    });

    test('a transient unread sample after the grant cannot replace it before the redraw', async () => {
        // Given - the permission is read while the Guide is still on screen
        let asked = false;
        let polled = false;
        const { shell } = answeringAt(0);
        const work = working(() => undefined);
        const engine = stepsOn({
            after: (_ms, then) => {
                then();
                return () => undefined;
            },
            work,
            transport: lined(() => () => undefined),
            shell: {
                ...shell,
                allow: () => {
                    asked = true;
                },
                permissions: async () => {
                    const notifications = asked ? (polled ? 'unread' : 'granted') : 'not-asked';
                    polled = asked;
                    return await Promise.resolve({
                        notifications,
                        login: 'granted',
                        'touch-id': 'granted',
                    });
                },
            },
        });
        let badge: unknown;
        engine.read('around/guide/notifications', {}, (answer) => {
            const step = answer.state === 'read' ? answer.document.blocks[0] : undefined;
            badge = step?.kind === 'steps' ? step.on.badge : undefined;
        });
        await work.settled();

        // When - the permission is granted and a second read would be missing
        await engine.act({
            arguments: {},
            call: 'permissions.ask',
            confirmed: { kind: 'none' },
            target: 'Notifications',
        });
        for (let turn = 0; turn < 8; turn += 1) {
            await work.settled();
        }

        // Then - every open step gets the actual answer
        expect(badge).toStrictEqual({ text: 'Granted', tone: 'ok' });
    });
});
