import { describe, expect, test, vi } from 'vitest';

import type { Engine } from '../../application/gateway/engine.ts';
import type { Shell } from '../../application/gateway/shell.ts';
import { working } from '../../application/gateway/work.ts';
import {
    refusingEngine,
    replayedEngine,
    unansweredEngine,
    unjudgedEngine,
} from '../../infrastructure/outbound/replaced-engine/replayed.ts';
import { compose, failed } from '../compose.ts';

const work = working(failed);

type Followed = {
    readonly close: () => void;
    readonly drawn: () => number;
    readonly said: () => string[];
};

function followed(engine: Engine): Followed {
    let drawn = 0;
    const said: string[] = [];
    const shell: Shell = {
        allow: () => undefined,
        drawn: () => {
            drawn += 1;
        },
        keep: () => undefined,
        kept: () => undefined,
        system: 'macos',
    };
    const close = compose(shell, work, engine).follow((sentence) => {
        said.push(sentence);
    });
    return { close, drawn: () => drawn, said: () => said };
}

describe('compose', () => {
    test('says the engine runs, with the version the engine gave', async () => {
        // Given - the recording of one Mac whose engine runs
        const engine = await replayedEngine('one-mac', work);

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - its line ends on the engine's state and version, and the shell was told there is something to read
        await vi.waitFor(() => {
            expect(desktop.said().at(-1)).toBe('Engine running · dev');
        });
        expect(desktop.drawn()).toBe(desktop.said().length);
        desktop.close();
    });

    test('says the engine is stopped when the engine says so', async () => {
        // Given - the recording whose engine answers that it is stopped
        const engine = await replayedEngine('engine-stopped', work);

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - it says stopped, and offers nothing but to open Spwn
        await vi.waitFor(() => {
            expect(desktop.said().at(-1)).toBe('Engine stopped. Open Spwn to start it.');
        });
        desktop.close();
    });

    test('says no engine answers, and where, when none is there', async () => {
        // Given - no engine answering at the place the desktop asks
        const engine = unansweredEngine('/Users/you/engine.sock', work);

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - it says where nobody answered
        await vi.waitFor(() => {
            expect(desktop.said().at(-1)).toBe(
                'No engine answers at /Users/you/engine.sock. Open Spwn to start it.',
            );
        });
        desktop.close();
    });

    test('says which side to update when the engine judges it does not fit, and never that it runs', async () => {
        // Given - the same Mac, its engine opening one revision below what the desktop reads
        const engine = await replayedEngine('one-mac', work, 'engine-older');

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - the verdict is the engine's, and the running line was never said
        await vi.waitFor(() => {
            expect(desktop.said().at(-1)).toBe(
                'The engine answers, and speaks an older revision of its state than revision 2, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn.',
            );
        });
        expect(desktop.said()).not.toContain('Engine running · dev');
        desktop.close();
    });

    test('says the newer side is the engine when the engine judges the desktop older', async () => {
        // Given - the same Mac, its engine opening one revision above what the desktop reads
        const engine = await replayedEngine('one-mac', work, 'app-older');

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - it names the revision it reads and which build to update
        await vi.waitFor(() => {
            expect(desktop.said().at(-1)).toBe(
                'The engine answers, and speaks a newer revision of its state than revision 2, the one Spwn Next reads. Spwn Next shows nothing until they match: update Spwn Next.',
            );
        });
        expect(desktop.said()).not.toContain('Engine running · dev');
        desktop.close();
    });

    test('says the engine answers and shows nothing while the engine gives no verdict', async () => {
        // Given - an engine that answers its hello and never opens its state
        const engine = await unjudgedEngine('one-mac', work);

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - it says the engine answers, never that it is looked for, and reads nothing of it
        await vi.waitFor(() => {
            expect(desktop.said().at(-1)).toBe(
                'The engine answers. Spwn Next shows nothing until the engine says whether it can be read.',
            );
        });
        expect(desktop.said()).not.toContain('Looking for the engine.');
        expect(desktop.said()).not.toContain('Engine running · dev');
        desktop.close();
    });

    test('says the refusal of an engine that refuses the hello', async () => {
        // Given - an engine that answers and refuses the hello in its own words
        const engine = refusingEngine(
            '/Users/you/engine.sock',
            'this engine speaks another api',
            work,
        );

        // When - the desktop follows it
        const desktop = followed(engine);

        // Then - the refusal is said as the engine gave it
        await vi.waitFor(() => {
            expect(desktop.said().at(-1)).toBe(
                'The engine answers, and its state could not be read: this engine speaks another api',
            );
        });
        desktop.close();
    });

    test('opens nothing where there is no page', () => {
        // Given - the desktop composed outside a page, as a proof loads it
        let drawn = 0;
        const shell: Shell = {
            allow: () => undefined,
            drawn: () => {
                drawn += 1;
            },
            keep: () => undefined,
            kept: () => undefined,
            system: 'macos',
        };

        // When - it is opened with no page, then closed
        const close = compose(shell, work).open(undefined);
        close();

        // Then - no engine was reached, so nothing was ever drawn
        expect(drawn).toBe(0);
    });
});
