import { clock } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Engine, EngineLine } from '../../application/gateway/engine.ts';
import type { Mac, Refusal, Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { demoEngine } from '../../infrastructure/outbound/demo/demo.ts';
import { chosen, firstOpened, launched, starting } from '../launch.ts';
import type { Demo } from '../launch.ts';
import { READ_AGAIN, refusalSaid, refusedIn } from '../refused.ts';

// value: what an engine that refused its start because the old Spwn stands in its home wrote on its stream of errors.
async function refused(): Promise<Refusal> {
    return await Promise.resolve({
        said: 'the old Spwn still stands in this home: /h/.local/bin/old\n  repair: remove the old Spwn first, then open Spwn again\n',
    });
}

describe('launch', () => {
    test('a release draws the engine and reads no word of its launch', () => {
        // Given - a release started with every word a build of development reads
        const launch = launched('release', [
            '--source',
            'demo',
            '--variant',
            'failed',
            '--page',
            'os/overview',
            '--collapsed',
            '--find',
            'linux',
        ]);

        // Then - none of them is read: the engine of this tree, which the app starts, where the shell kept the desktop
        expect(launch).toStrictEqual({
            collapsed: false,
            page: undefined,
            sought: undefined,
            variant: 'drawn',
            source: 'engine',
        });
    });

    test('a launch on a shell that kept nothing opens the Guide, unless it asks for a page; a kept desktop opens where it was', () => {
        // Given - a release and a demo, each on a shell that kept nothing, one asking for a page, and one that kept the desktop
        const release = launched('release', []);
        const demo = launched('dev', []);
        const paged = launched('dev', ['--page', 'os/overview']);

        // When - each is opened on what its shell kept
        const opened = [
            firstOpened(release, undefined),
            firstOpened(demo, undefined),
            firstOpened(paged, undefined),
            firstOpened(release, '{"page":"machine/overview"}'),
        ].map((launch) => launch.page);

        // Then - the two first launches open the Guide, the page asked is kept, and a kept desktop asks for none
        expect(opened).toStrictEqual(['around/guide', 'around/guide', 'os/overview', undefined]);
    });

    test('a build of development with no word draws the demo as drawn', () => {
        // Given - a build of development started with no word of its own
        const launch = launched('dev', []);

        // Then - nothing is asked for but the demo
        expect(launch).toStrictEqual({
            collapsed: false,
            page: undefined,
            sought: undefined,
            variant: 'drawn',
            source: 'demo',
        });
    });

    test('a build of development reads its source, its variant, its page, its bar and what Find seeks, and no unknown variant', () => {
        // Given - a launch that asks for each, and one that asks for a variant the demo has not
        const asked = launched('dev', [
            '--source',
            'engine',
            '--variant',
            'failed',
            '--page',
            'os/overview',
            '--collapsed',
            '--find',
            'linux',
        ]);
        const unknown = launched('dev', ['--variant', 'broken', '--source', 'elsewhere']);

        // Then - each word is read, and what is unknown falls back to the demo as drawn
        expect(asked).toStrictEqual({
            collapsed: true,
            page: 'os/overview',
            sought: 'linux',
            variant: 'failed',
            source: 'engine',
        });
        expect(unknown.variant).toBe('drawn');
        expect(unknown.source).toBe('demo');
        expect(launched('dev', ['--source', 'replaced']).source).toBe('demo');
    });

    test('a shell started by a launch says the page asked once, then what it kept', () => {
        // Given - a shell that kept a page and a width, started on another page
        const kept = JSON.stringify({ page: 'machine/overview', width: 300 });
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => kept,
            system: 'macos',
        };
        const started = starting(shell, launched('dev', ['--page', 'agent/overview']));

        // Then - the first read opens the page asked and keeps the rest, and the next is the shell's own
        expect(JSON.parse(started.kept() ?? '')).toStrictEqual({
            collapsed: false,
            page: 'agent/overview',
            width: 300,
        });
        expect(started.kept()).toBe(kept);
        expect(starting(shell, launched('dev', []))).toBe(shell);
        expect(starting(shell, launched('dev', ['--find', 'linux'])).sought).toBe('linux');
    });

    test('the demo a launch draws is handed what the shell read of this Mac', () => {
        // Given - a shell that read an Apple silicon Mac, and a demo that keeps what it is handed
        const mac: Mac = { chip: 'apple', free: 64_000_000_000 };
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            mac,
            system: 'macos',
        };
        const handed: (Mac | undefined)[] = [];
        const demo: Demo = (_variant, read) => {
            handed.push(read.mac);
            return demoEngine('drawn', [], {}, { allow: () => undefined });
        };

        // When - a build of development is launched on the demo
        chosen(launched('dev', []), demo, { shell, work: working(() => undefined) });

        // Then - the demo was handed that Mac
        expect(handed).toStrictEqual([mac]);
    });

    test('a release draws the step This Mac from what the shell read, through the engine it starts', () => {
        // Given - a shell that read a Mac short of room, and a release reaching its process by a silent double
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            mac: { chip: 'apple', free: 21_000_000_000 },
            system: 'macos',
        };
        const asked: string[] = [];
        const engine = chosen(launched('release', []), undefined, {
            shell,
            transport: (call) => {
                asked.push(call);
                return () => undefined;
            },
            work: working(() => undefined),
        });

        // When - the Guide is read on its step This Mac
        let heard: unknown;
        engine.read('around/guide/this-mac', {}, (answer) => {
            heard = answer.state === 'read' ? answer.document.blocks[0] : answer;
        });

        // Then - the step says the room is short, as the shell read it, and the engine was asked its hypervisor
        expect(heard).toMatchObject({
            on: { badge: { text: '21 GB free, 50 GB needed', tone: 'warn' } },
        });
        expect(asked).toStrictEqual(['hypervisor.show']);
    });

    test('a refused start of the engine is said in the window in its own words, with its repair (R3)', async () => {
        // Given - an engine nobody answers, and a shell whose engine refused its start as an old install refuses
        const work = working((error) => {
            throw error;
        });
        const lines: EngineLine[] = [];
        const absent: Engine = {
            act: async () => await Promise.resolve({ state: 'refused' as const, why: '' }),
            follow: (heard) => {
                heard({ at: '/h/.local/state/spwn-next/engine.sock', state: 'absent' });
                return () => undefined;
            },
            list: () => () => undefined,
            navigate: () => () => undefined,
            plan: async () => await Promise.resolve({ state: 'refused' as const, why: '' }),
            read: () => () => undefined,
        };

        // When - the line of the engine is followed, and the shell has read the refusal
        refusedIn(absent, { refused }, work).follow((line) => {
            lines.push(line);
        });
        await work.settled();

        // Then - nobody answers, then the same line with the engine's sentence and its repair
        expect(lines).toStrictEqual([
            { at: '/h/.local/state/spwn-next/engine.sock', state: 'absent' },
            {
                at: '/h/.local/state/spwn-next/engine.sock',
                state: 'absent',
                unplaced:
                    "Spwn's engine refused to open: the old Spwn still stands in this home: /h/.local/bin/old. To repair it: remove the old Spwn first, then open Spwn again.",
            },
        ]);
    });

    test("a release reads its engine's refusal again on the window's clock while nobody answers (PREVIEW-FIX)", async () => {
        // Given - a release whose engine nobody answers, and a shell that counts its reads of the refusal
        using scheduler = clock.run('2026-12-06T10:00:00Z');
        const work = working((error) => {
            throw error;
        });
        let reads = 0;
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            refused: async (): Promise<undefined> => {
                reads += 1;
                await Promise.resolve();
            },
            system: 'macos',
        };
        const engine = chosen(launched('release', []), undefined, {
            shell,
            transport: (_call, _input, heard) => {
                heard({
                    at: '/h/.local/state/spwn-next/engine.sock',
                    kind: 'absent',
                    said: 'none',
                });
                return () => undefined;
            },
            work,
        });
        const stop = engine.follow(() => undefined);
        await clock.advance(100);
        const first = reads;

        // When - three of the window's waits pass
        await clock.advance(3 * READ_AGAIN);
        stop();

        // Then - read once at the first line, then again at each wait
        expect([first, reads - first]).toStrictEqual([1, 3]);
    });

    test.each([
        ['nothing said', '', undefined],
        [
            'a refusal with no repair',
            'the home is not absolute\n',
            "Spwn's engine refused to open: the home is not absolute.",
        ],
    ] as const)(
        'a refusal of the start is said from what the engine wrote: %s (R3)',
        (_case, said, sentence) => {
            // Given - what the engine wrote on its stream of errors
            const written = said;

            // Then - the window's sentence, or none
            expect(refusalSaid(written, 'Spwn')).toBe(sentence);
        },
    );

    test('a line that says nobody answers and already says why keeps that reason, and the shell is not asked (R3)', async () => {
        // Given - a line that carries why the app started no engine, and a shell that counts its reads
        const work = working((error) => {
            throw error;
        });
        let asked = 0;
        const lines: EngineLine[] = [];
        const placed: Engine = {
            act: async () => await Promise.resolve({ state: 'refused' as const, why: '' }),
            follow: (heard) => {
                heard({ at: '/x', state: 'absent', unplaced: 'move it to /Applications' });
                return () => undefined;
            },
            list: () => () => undefined,
            navigate: () => () => undefined,
            plan: async () => await Promise.resolve({ state: 'refused' as const, why: '' }),
            read: () => () => undefined,
        };

        // When - it is followed
        refusedIn(
            placed,
            {
                refused: async () => {
                    asked += 1;
                    return await Promise.resolve({ said: 'other' });
                },
            },
            work,
        ).follow((line) => {
            lines.push(line);
        });
        await work.settled();

        // Then - its own reason alone, and no read of the refusal
        expect([lines, asked]).toStrictEqual([
            [{ at: '/x', state: 'absent', unplaced: 'move it to /Applications' }],
            0,
        ]);
    });

    test('a page that draws the permissions reads them again each time the window comes back to the front', async () => {
        // Given - a release over a shell that counts its reads and hands the window's returns to the front
        let reads = 0;
        const returns = new Set<() => void>();
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => undefined,
            focused: (heard) => {
                returns.add(heard);
                return () => {
                    returns.delete(heard);
                };
            },
            keep: () => undefined,
            kept: () => undefined,
            network: { open: () => undefined, reach: async () => await Promise.resolve('allowed') },
            permissions: async () => {
                reads += 1;
                return await Promise.resolve({
                    login: 'granted',
                    notifications: reads > 1 ? 'granted' : 'not-asked',
                    'touch-id': 'granted',
                });
            },
            system: 'macos',
        };
        const work = working(() => undefined);
        const engine = chosen(launched('release', []), undefined, {
            shell,
            transport: () => () => undefined,
            work,
        });
        let badge: unknown;
        const close = engine.read('around/guide/notifications', {}, (answer) => {
            const walk = answer.state === 'read' ? answer.document.blocks[0] : undefined;
            badge = walk?.kind === 'steps' ? walk.on.badge : undefined;
        });
        await work.settled();
        const before = badge;

        // When - the owner answered macOS's prompt and the window comes back to the front, then the page is closed
        for (const heard of returns) {
            heard();
        }
        await work.settled();
        close();

        // Then - the step was read again and says what macOS now says; a closed page listens no more
        expect([before, badge]).toStrictEqual([
            { text: 'Not asked', tone: 'plain' },
            { text: 'Granted', tone: 'ok' },
        ]);
        expect([reads, returns.size]).toStrictEqual([2, 0]);
    });

    test('after Allow, the step Notifications turns granted once macOS says the owner answered, the window never back to the front (plan amendment 193 (1))', async () => {
        // Given - a release whose shell says the notifications not asked until its fourth read, a timer that runs at
        // once and counts its waits, and no return of the window to the front
        let reads = 0;
        let waits = 0;
        let allowed = 0;
        const shell: Shell = {
            allow: () => {
                allowed += 1;
            },
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            network: { open: () => undefined, reach: async () => await Promise.resolve('allowed') },
            permissions: async () => {
                reads += 1;
                return await Promise.resolve({
                    login: 'granted',
                    notifications: reads > 3 ? 'granted' : 'not-asked',
                    'touch-id': 'granted',
                });
            },
            system: 'macos',
        };
        const work = working(() => undefined);
        const engine = chosen(launched('release', []), undefined, {
            after: (_ms, then) => {
                waits += 1;
                then();
                return () => undefined;
            },
            shell,
            transport: () => () => undefined,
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

        // Then - asked once, read again until macOS said it, then drawn granted, and no read after
        expect([before, badge, allowed, waits]).toStrictEqual([
            { text: 'Not asked', tone: 'plain' },
            { text: 'Granted', tone: 'ok' },
            1,
            3,
        ]);
    });
});
