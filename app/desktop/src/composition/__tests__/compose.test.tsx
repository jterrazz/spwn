import { button, clock, component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import { servedOf } from '../../application/fleet/read.ts';
import type { EngineLine } from '../../application/gateway/engine.ts';
import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { line, lined } from '../../infrastructure/outbound/engine/fleet/__tests__/bench.ts';
import type { Lined } from '../../infrastructure/outbound/engine/fleet/__tests__/bench.ts';
import { fixtureFleet } from '../../infrastructure/outbound/fixture/fleet.ts';
import { compose, fleetOf, windowOf } from '../compose.ts';
import type { Fixture, Reached } from '../compose.ts';
import { guiding } from '../guide.ts';
import { keeping, keptOf, launched, stepsOn, walking } from '../launch.ts';
import type { Launch } from '../launch.ts';
import { READ_AGAIN } from '../refused.ts';

// value: the socket of an engine nobody answers, and the transport that says so of every call.
const SOCKET = '/h/.local/state/spwn-next/engine.sock';
const NOBODY: Lined = lined((_call, _input, heard) => {
    heard({ at: SOCKET, kind: 'absent', said: 'none' });
    return () => undefined;
});

// value: the fixture as a build of development hands it, on the window's clock.
const FIXTURE: Fixture = (variant) =>
    fixtureFleet({
        timer: {
            after: (ms, then) => {
                const waiting = globalThis.setTimeout(then, ms);
                return () => {
                    globalThis.clearTimeout(waiting);
                };
            },
        },
        variant,
    });

type Stood = { readonly drawn: () => number; readonly shell: Shell };

// value: a shell that keeps what it is given, starting from `held`, and counts each time it is told the page drew.
function stood(held?: string): Stood {
    let kept = held;
    let drawn = 0;
    return {
        drawn: () => drawn,
        shell: {
            allow: () => undefined,
            app: 'Spwn',
            drawn: () => {
                drawn += 1;
            },
            keep: (text) => {
                kept = text;
            },
            kept: () => kept,
            mac: { chip: 'apple', free: 212_000_000_000, name: 'Macbook' },
            system: 'macos',
        },
    };
}

// value: the window a launch draws over the fixture, with the Guide of the desktop's own steps.
function drawnOn(on: Stood, launch: Launch) {
    const work = working(() => undefined);
    const fleet = FIXTURE('drawn');
    const guide = guiding(
        stepsOn({ shell: on.shell, transport: lined(() => () => undefined), work }),
        on.shell,
        fleet,
    );
    return windowOf({ fleet, guide, launch, shell: on.shell, work });
}

describe('compose', () => {
    test('a release reads the engine even where its entry hands a fixture, and a build of development the fixture', () => {
        // Given - a fixture handed in, as only a build of development's entry does
        const reached = { shell: stood().shell, work: working(() => undefined) };

        // Then - a release never draws it, a build of development does unless it asks for the engine
        expect(fleetOf(launched('release', []), FIXTURE, reached).source).toBe('engine');
        expect(fleetOf(launched('dev', []), FIXTURE, reached).source).toBe('fixture');
        expect(fleetOf(launched('dev', ['--source', 'engine']), FIXTURE, reached).source).toBe(
            'engine',
        );
        expect(fleetOf(launched('dev', []), undefined, reached).source).toBe('engine');
    });

    test('a machine keeps its colour when another is deleted and the app is opened again', () => {
        // Given - a shell that kept the route, and an engine that lists three machines, then two at the next opening
        const on = stood(keeping(undefined, '#/machines'));
        const coloursAt = (ids: readonly string[]) => {
            const listed = ids.map((id) => ({ id, name: id, state: 'running' }));
            let seen: readonly unknown[] = [];
            const stop = fleetOf(launched('release', []), undefined, {
                shell: on.shell,
                transport: lined((call, _input, heard) => {
                    if (call === 'machines.watch') {
                        heard(line({ each: { machines: listed } }));
                    }
                    return () => undefined;
                }),
                work: working(() => undefined),
            }).devices((read) => {
                const machines =
                    read.kind === 'read' ? servedOf(read.value[0]?.machines ?? []) : [];
                seen = (machines ?? []).map((one) => [one.id, one.colour]);
            });
            stop();
            return seen;
        };
        const first = coloursAt(['books', 'charts', 'dev']);
        const next = coloursAt(['charts', 'dev']);

        // Then - the two left are drawn as before, and the route is still kept
        expect(first).toStrictEqual([
            ['books', '--k1'],
            ['charts', '--k2'],
            ['dev', '--k3'],
        ]);
        expect(next).toStrictEqual(first.slice(1));
        expect(keptOf(on.shell.kept()).route).toBe('#/machines');
    });

    test("a release says why its process started no engine, and its engine's refusal once the shell read it (R3)", async () => {
        // Given - two releases nobody answers: a process that said why, and a shell that read a refused memory
        using scheduler = clock.run('2026-12-06T10:00:00Z');
        const work = working((error) => {
            throw error;
        });
        const stops: (() => void)[] = [];
        const lines = (reached: Partial<Reached>): EngineLine[] => {
            const heard: EngineLine[] = [];
            stops.push(
                fleetOf(launched('release', []), undefined, {
                    shell: stood().shell,
                    transport: NOBODY,
                    work,
                    ...reached,
                }).engine((read) => {
                    if (read.kind === 'read') {
                        heard.push(read.value);
                    }
                }),
            );
            return heard;
        };

        // When - the line of each is followed, and the shell has answered
        const unplaced = lines({ unplaced: 'Move Spwn to Applications.' });
        const refused = lines({
            shell: {
                ...stood().shell,
                fresh: async () =>
                    await Promise.resolve({ aside: 'memory.db.bak', state: 'aside' }),
                refused: async () =>
                    await Promise.resolve({ fresh: true, said: 'the memory holds another shape' }),
            },
        });
        await clock.advance(100);
        for (const stop of stops) {
            stop();
        }

        // Then - neither only says nobody answers: the process's reason, and the engine's words with the fresh memory
        expect([unplaced.at(-1), refused.at(-1)]).toStrictEqual([
            { at: SOCKET, state: 'absent', unplaced: 'Move Spwn to Applications.' },
            {
                at: SOCKET,
                fresh: true,
                state: 'absent',
                unplaced: "Spwn's engine refused to open: the memory holds another shape.",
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
            ...stood().shell,
            refused: async (): Promise<undefined> => {
                reads += 1;
                await Promise.resolve();
            },
        };
        const fleet = fleetOf(launched('release', []), undefined, {
            shell,
            transport: NOBODY,
            work,
        });
        const stop = fleet.engine(() => undefined);
        await clock.advance(100);
        const first = reads;

        // When - three of the window's waits pass
        await clock.advance(3 * READ_AGAIN);
        const initial = reads;
        await clock.advance(54_000);
        stop();

        // Then - read once at the first line, then again at each wait
        expect([first, initial - first]).toStrictEqual([1, 3]);
        expect(reads).toBe(7);
    });

    test('the window tells the shell it drew, draws no Guide once walked, and keeps each route it moves to', async () => {
        // Given - a shell that kept the Machines page, after the Guide was walked
        globalThis.history.replaceState(null, '', '#/machines');
        const on = stood(keeping(walking(undefined), '#/machines'));

        // When - the window is drawn, then a press moves it to the Library
        const result = await component.render(
            drawnOn(on, launched('release', [])),
            async (visitor) => {
                await visitor.see(heading('Machines'));
                await visitor.click(button('Library'));
                await visitor.see(heading('Library'));
            },
        );

        // Then - it told the shell once, drew no Guide, and kept the route it moved to beside the Guide's mark
        expect([on.drawn(), result.html.text.includes('id="guide"')]).toStrictEqual([1, false]);
        expect(keptOf(on.shell.kept())).toStrictEqual({
            guide: 'walked',
            route: '#/library/gallery',
        });
    });

    test('a first launch draws the Guide over the Command post, and keeps the route without the mark', async () => {
        // Given - a shell that kept nothing, on the window's first address
        globalThis.history.replaceState(null, '', '#/overview');
        const on = stood();

        // When - the window is drawn
        const result = await component.render(
            drawnOn(on, launched('release', [])),
            async (visitor) => {
                await visitor.see(heading('Command post'));
                await visitor.see(heading('What do you call this Mac?'));
            },
        );

        // Then - the Guide is over the window, and what is kept is the route alone, so the next launch draws it again
        expect(result.html.text).toContain('id="guide"');
        expect(keptOf(on.shell.kept())).toStrictEqual({ route: '#/overview' });
    });

    test('opens nothing where the page has no mount', () => {
        // Given - a desktop over a shell that kept a route
        const on = stood(keeping(walking(undefined), '#/devices'));
        const asked = compose({
            fleet: FIXTURE('drawn'),
            launch: launched('dev', ['--page', 'settings']),
            shell: on.shell,
            work: working(() => undefined),
        });

        // When - the desktop is opened in a page with no mount, and in no page at all
        asked.open(globalThis.document)();
        asked.open(undefined)();

        // Then - nothing was drawn and the shell was never told a page drew
        expect([on.drawn(), asked.system]).toStrictEqual([0, 'macos']);
    });
});
