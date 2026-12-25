import { button, component, content, disabled } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test, vi } from 'vitest';

import { absentSaid } from '../../../../../application/fleet/rules.ts';
import type { Absent } from '../../../../../application/fleet/rules.ts';
import type { Shell as App, Freshened } from '../../../../../application/gateway/shell.ts';
import { working } from '../../../../../application/gateway/work.ts';
import { shellOf } from '../fleet.ts';
import { FRESH, PATIENCE } from '../refused.tsx';
import { Shell } from '../shell.tsx';
import { FLEET, SHOWN } from './shown.ts';

// value: the refusal of a memory of another shape, as the composition says it on the engine's line.
const REFUSED =
    "Spwn Next's engine refused to open: the memory holds another shape than this build's. To repair it: start fresh.";

const SOCKET = '/h/.local/state/spwn-next/engine.sock';

// value: a shell named Spwn Next that counts each yes to a fresh memory, and answers it once the proof `settle`s it.
function standing(): {
    readonly app: App;
    readonly asked: () => number;
    readonly settle: (done: Freshened) => void;
} {
    let asked = 0;
    let settle: ((done: Freshened) => void) | undefined;
    return {
        app: {
            allow: () => undefined,
            app: 'Spwn Next',
            drawn: () => undefined,
            fresh: async () => {
                asked += 1;
                return await new Promise<Freshened>((resolve) => {
                    settle = resolve;
                });
            },
            keep: () => undefined,
            kept: () => undefined,
            system: 'macos',
        },
        asked: () => asked,
        settle: (done) => {
            settle?.(done);
        },
    };
}

function shell(line: Absent, app?: App): ReactElement {
    globalThis.history.replaceState(null, '', '#/overview');
    const work = working((error) => {
        throw error;
    });
    return (
        <Shell
            clock={() => 0}
            find={() => undefined}
            fleet={FLEET}
            pages={[]}
            {...(app === undefined ? {} : { shell: app })}
            tabs={[]}
            view={{ ...SHOWN, engine: { absent: line, pose: 'breath', said: 'No engine answers' } }}
            work={work}
        />
    );
}

describe('refused', () => {
    test.each([
        [
            'an engine nobody answers, with no reason',
            { at: SOCKET, state: 'absent' },
            "Spwn Next's engine does not start. Quit and reopen Spwn Next.",
        ],
        [
            'why the process started none',
            { at: SOCKET, state: 'absent', unplaced: 'Move Spwn Next to Applications.' },
            'Move Spwn Next to Applications.',
        ],
        [
            'no engine installed',
            { at: undefined, state: 'absent' },
            'No engine is installed on this Mac. Open Spwn Next to install it.',
        ],
    ] as const)(
        'the sentence of an engine nobody answers says what to do and no path: %s (R3)',
        (_case, line, said) => {
            // Given - the line of an engine nobody answers
            const absent: Absent = line;

            // Then - the window's sentence, in the name of its app
            expect(absentSaid(absent, 'Spwn Next')).toBe(said);
        },
    );

    test('the frame the shell forms carries the line of an engine nobody answers, and none of one that runs', () => {
        // Given - what the window heard of an engine nobody answers, then of one that runs
        const waiting = { kind: 'waiting' } as const;
        const heard = {
            devices: waiting,
            extensions: waiting,
            health: waiting,
            library: waiting,
            needs: waiting,
            operations: waiting,
        };
        const absent: Absent = { at: SOCKET, fresh: true, state: 'absent', unplaced: REFUSED };

        // When - the shell forms its frame of each
        const down = shellOf(
            { ...heard, engine: { at: 0, kept: false, kind: 'read', value: absent } },
            0,
        );
        const up = shellOf(
            {
                ...heard,
                devices: { kind: 'read', at: 1, kept: false, value: [] },
                engine: { at: 0, kept: false, kind: 'read', value: { state: 'running' } },
            },
            0,
        );

        // Then - the first carries the line whole, the second none
        expect([down.engine, up.engine]).toStrictEqual([
            { absent, pose: 'breath', said: 'No engine answers' },
            { pose: 'breath', said: 'Engine ready' },
        ]);
    });

    test("the sidebar draws the engine's refusal in its words, and a fresh memory only where the line offers it (R3)", async () => {
        // Given - an engine that refused its start, on a line that offers no fresh memory, in the window of Spwn Next
        const on = standing();
        const line: Absent = { at: SOCKET, state: 'absent', unplaced: REFUSED };

        // When - the window is drawn
        const result = await component.render(shell(line, on.app), async (visitor) => {
            await visitor.see(content(REFUSED));
        });

        // Then - the sentence is said as a status, and no fresh memory is offered
        expect(result.html.text).toContain('data-engine="absent"');
        expect(result.html.text).not.toContain(FRESH.ask);
    });

    test('an engine the app starts again by itself asks nothing of the owner until the app gave up', async () => {
        // Given - an engine nobody answers, with no reason
        const line: Absent = { at: SOCKET, state: 'absent' };
        const wait = vi.spyOn(globalThis, 'setTimeout');

        // When - the window is drawn, then the app spent its starts
        let first: null | string = '';
        const result = await component.render(shell(line, standing().app), async (visitor) => {
            first = document.body.textContent;
            const given = wait.mock.calls.find(([, after]) => after === PATIENCE)?.[0];
            if (typeof given === 'function') {
                given();
            }
            await visitor.see(
                content("Spwn Next's engine does not start. Quit and reopen Spwn Next."),
            );
        });
        wait.mockRestore();

        // Then - nothing is asked at first, and no path is ever on the page
        expect(first).not.toContain('Quit and reopen');
        expect(result.html.text).not.toContain(SOCKET);
    });

    test('a window drawn outside a shell that names an app says no sentence of its own', async () => {
        // Given - the same line, and no shell
        const line: Absent = { at: SOCKET, fresh: true, state: 'absent', unplaced: REFUSED };

        // When - the window is drawn
        const result = await component.render(shell(line));

        // Then - nothing is said in a name of its own, and nothing is offered
        expect(result.html.text).not.toContain('data-engine="absent"');
        expect(result.html.text).not.toContain(FRESH.ask);
    });

    test('a fresh memory is asked first, Cancel hands nothing, and only the yes reaches the shell', async () => {
        // Given - an engine that refused a memory of another shape, which the shell can set aside
        const on = standing();
        const line: Absent = { at: SOCKET, fresh: true, state: 'absent', unplaced: REFUSED };
        const counts: number[] = [];

        // When - the owner presses the repair, cancels, presses again and says yes, and the shell answers
        const result = await component.render(shell(line, on.app), async (visitor) => {
            await visitor.click(button(FRESH.ask));
            await visitor.see(
                content(
                    "Spwn Next moves memory.db aside, under a new name in its folder, and starts its engine with an empty memory. Nothing is deleted, and your machines' disks stay.",
                ),
            );
            counts.push(on.asked());
            await visitor.click(button(FRESH.no));
            await visitor.gone(button(FRESH.yes));
            counts.push(on.asked());
            await visitor.click(button(FRESH.ask));
            await visitor.click(button(FRESH.yes));
            await visitor.see(disabled(button(FRESH.yes)));
            counts.push(on.asked());
            on.settle({ aside: 'memory.db.shape-7.bak', state: 'aside' });
            await visitor.see(
                content(
                    'memory.db was set aside as memory.db.shape-7.bak. The engine starts again with an empty memory.',
                ),
            );
        });

        // Then - nothing reached the shell before the yes, and it was asked once
        expect(counts).toStrictEqual([0, 0, 1]);
        expect(result.html.text).not.toContain(FRESH.yes);
    });

    test('a fresh memory the process refused is said in its words, and can be asked again', async () => {
        // Given - the same refusal, and a shell whose process refuses to move the memory
        const on = standing();
        const line: Absent = { at: SOCKET, fresh: true, state: 'absent', unplaced: REFUSED };

        // When - the owner says yes, and the process refuses
        await component.render(shell(line, on.app), async (visitor) => {
            await visitor.click(button(FRESH.ask));
            await visitor.click(button(FRESH.yes));
            on.settle({ state: 'refused', why: 'the engine still runs' });

            // Then - its words are said as a sentence, and the repair is offered again
            await visitor.see(content('The engine still runs.'));
            await visitor.see(button(FRESH.ask));
        });
        expect(on.asked()).toBe(1);
    });
});
