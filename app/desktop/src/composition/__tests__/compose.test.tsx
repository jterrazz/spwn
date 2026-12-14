import { button, component, heading } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import { fixtureFleet } from '../../infrastructure/outbound/fixture/fleet.ts';
import { compose, fleetOf, questionsOf, windowOf } from '../compose.ts';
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

// value: the window a launch draws over the fixture, with the Guide of the desktop's own steps.
function drawnOn(on: Stood, launch: Launch) {
    const work = working(() => undefined);
    const fleet = FIXTURE('drawn');
    const guide = guiding(
        stepsOn({ shell: on.shell, transport: () => () => undefined, work }),
        on.shell,
        fleet,
        questionsOf('Spwn'),
    );
    return windowOf({ fleet, guide, launch, shell: on.shell, work });
}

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
