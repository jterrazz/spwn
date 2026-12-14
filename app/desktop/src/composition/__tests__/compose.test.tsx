import { describe, expect, test } from 'vitest';

import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { fixtureFleet } from '../../infrastructure/outbound/fixture/fleet.ts';
import { compose, fleetOf, questionsOf } from '../compose.ts';
import type { Fixture } from '../compose.ts';
import { guiding } from '../guide.ts';
import { keeping, keptOf, launched, stepsOn, walking } from '../launch.ts';
import type { Launch } from '../launch.ts';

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

// value: the desktop opened in this page over the fixture, with the Guide of the desktop's own steps, on a mount of
// value: its own; the hash starts empty, as a window's first page does.
function opened(
    on: Stood,
    launch: Launch,
): { readonly close: () => void; readonly root: HTMLElement } {
    globalThis.history.replaceState(null, '', globalThis.location.pathname);
    const root = globalThis.document.createElement('div');
    root.id = 'desktop';
    root.style.display = 'contents';
    globalThis.document.body.append(root);
    const work = working(() => undefined);
    const fleet = FIXTURE('drawn');
    const guide = guiding(
        stepsOn({ shell: on.shell, transport: () => () => undefined, work }),
        on.shell,
        fleet,
        questionsOf('Spwn'),
    );
    const close = compose({ fleet, guide, launch, shell: on.shell, work }).open(
        globalThis.document,
    );
    return {
        close: () => {
            close();
            root.remove();
        },
        root,
    };
}

const headingOf = (root: HTMLElement): string | undefined =>
    root.querySelector('main h1')?.textContent ?? undefined;

describe('compose', () => {
    test('a release reads the engine even where its entry hands a fixture, and a build of development the fixture', () => {
        // Given - a fixture handed in, as only a build of development's entry does
        const work = working(() => undefined);

        // Then - a release never draws it, a build of development does unless it asks for the engine
        expect(fleetOf(launched('release', []), FIXTURE, work).source).toBe('engine');
        expect(fleetOf(launched('dev', []), FIXTURE, work).source).toBe('fixture');
        expect(fleetOf(launched('dev', ['--source', 'engine']), FIXTURE, work).source).toBe(
            'engine',
        );
        expect(fleetOf(launched('dev', []), undefined, work).source).toBe('engine');
    });

    test('the window opens where the shell kept it, tells the shell it drew, and keeps each route it moves to', async () => {
        // Given - a shell that kept the Machines page, after the Guide was walked
        const on = stood(keeping(walking(undefined), '#/machines'));

        // When - the desktop opens, then the window moves to Devices
        const { close, root } = opened(on, launched('release', []));
        await expect.poll(() => headingOf(root)).toBe('Machines');
        globalThis.location.hash = '#/devices';
        await expect.poll(() => headingOf(root)).toBe('Devices');
        await expect.poll(() => keptOf(on.shell.kept()).route).toBe('#/devices');
        const guided = root.ownerDocument.querySelector('#guide') !== null;
        close();

        // Then - it drew the page kept, told the shell once, drew no Guide and kept the route with the Guide's mark
        expect([on.drawn(), guided]).toStrictEqual([1, false]);
        expect(JSON.parse(on.shell.kept() ?? '')).toStrictEqual({
            guide: 'walked',
            route: '#/devices',
        });
    });

    test('a launch that asks for a page opens there, and a first launch draws the Guide over the Command post', async () => {
        // Given - a shell that kept nothing
        const first = stood();
        const asked = stood();

        // When - one desktop is launched with no word, the other asks for Settings
        const one = opened(first, launched('release', []));
        await expect.poll(() => globalThis.document.querySelector('#guide') !== null).toBe(true);
        const firstHeading = headingOf(one.root);
        one.close();
        const other = opened(asked, launched('dev', ['--page', 'settings']));
        await expect.poll(() => headingOf(other.root)).toBe('Settings');
        const guided = globalThis.document.querySelector('#guide') !== null;
        other.close();

        // Then - the first draws the Guide over the Command post; the one that asked for a page draws none
        expect([firstHeading, guided]).toStrictEqual(['Command post', false]);
    });

    test('opens nothing where the page has no mount', () => {
        // Given - a page with no mount for the desktop
        const on = stood();
        const work = working(() => undefined);

        // When - the desktop is opened there, and in no page at all
        const there = compose({
            fleet: FIXTURE('drawn'),
            launch: launched('release', []),
            shell: on.shell,
            work,
        });
        there.open(globalThis.document)();
        there.open(undefined)();

        // Then - nothing was drawn, and the shell was never told a page drew
        expect([on.drawn(), there.system]).toStrictEqual([0, 'macos']);
    });
});
