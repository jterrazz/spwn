// @vitest-environment happy-dom
import { describe, expect, test, vi } from 'vitest';

import type { Engine } from '../../application/gateway/engine.ts';
import type { Shell } from '../../application/gateway/shell.ts';
import {
    replayedEngine,
    unansweredEngine,
} from '../../infrastructure/outbound/replaced-engine/replayed.ts';
import { compose } from '../compose.ts';

type Opened = {
    readonly close: () => void;
    readonly drawn: () => number;
    readonly line: () => string;
};

function opened(engine: Engine): Opened {
    let drawn = 0;
    const shell: Shell = {
        drawn: () => {
            drawn += 1;
        },
        system: 'macos',
    };
    document.body.innerHTML = '<main id="desktop"></main>';
    const close = compose(shell, engine).open(document);
    return {
        close,
        drawn: () => drawn,
        line: () => document.querySelector('#desktop .engine')?.textContent ?? '',
    };
}

describe('desktop', () => {
    test('says the engine runs, with the version the engine gave', async () => {
        // Given - the recorded world of one Mac whose engine runs
        const engine = await replayedEngine('one-mac');

        // When - the desktop opens
        const desktop = opened(engine);

        // Then - its one line is the engine's state and version, and the shell was told the window has drawn
        await vi.waitFor(() => {
            expect(desktop.line()).toBe('Engine running · dev');
        });
        expect(desktop.drawn()).toBeGreaterThan(0);
        desktop.close();
    });

    test('says the engine is stopped when the engine says so', async () => {
        // Given - the recorded world whose engine answers that it is stopped
        const engine = await replayedEngine('engine-stopped');

        // When - the desktop opens
        const desktop = opened(engine);

        // Then - it says stopped, and offers nothing but to open Spwn
        await vi.waitFor(() => {
            expect(desktop.line()).toBe('Engine stopped. Open Spwn to start it.');
        });
        desktop.close();
    });

    test('says no engine answers, and where, when none is there', async () => {
        // Given - no engine answering at the place the desktop asks
        const engine = unansweredEngine('/Users/you/engine.sock');

        // When - the desktop opens
        const desktop = opened(engine);

        // Then - it says where nobody answered
        await vi.waitFor(() => {
            expect(desktop.line()).toBe(
                'No engine answers at /Users/you/engine.sock. Open Spwn to start it.',
            );
        });
        desktop.close();
    });

    test('says which side to update when the engine judges it does not fit, and reads nothing more', async () => {
        // Given - the same Mac, its engine opening one revision below what the desktop reads
        const engine = await replayedEngine('one-mac', 'engine-older');

        // When - the desktop opens
        const desktop = opened(engine);

        // Then - the verdict is the engine's, and the running line is never said
        await vi.waitFor(() => {
            expect(desktop.line()).toBe(
                'The engine is older than Spwn Next can read. Update Spwn.',
            );
        });
        desktop.close();
    });

    test('opens nothing in a page that holds no place for it', () => {
        // Given - a page with no element of the desktop
        document.body.innerHTML = '';
        const shell: Shell = { drawn: () => undefined, system: 'macos' };

        // When - the desktop opens there
        const close = compose(shell).open(document);

        // Then - nothing is drawn, and no engine was reached
        expect(document.body.innerHTML).toBe('');
        close();
    });
});
