import { button, component, content, focused, heading } from '@jterrazz/test';
import type { ReactElement } from 'react';
import { describe, expect, test } from 'vitest';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Operation } from '../../../../../application/fleet/model.ts';
import type { Read } from '../../../../../application/fleet/read.ts';
import { UNSERVED } from '../../../../../application/fleet/read.ts';
import type { Shell } from '../../../../../application/gateway/shell.ts';
import type { PageModule } from '../../shell/modules.ts';
import { Overlaid } from '../overlaid.tsx';
import { QUITTING, quittingSaid } from '../quitting.tsx';
import { fleetOf, NOW } from './world.ts';

// value: an operation the window holds, running until it is said `ended`.
const MAKING: Operation = {
    cancellable: true,
    id: '0f',
    label: 'Making web',
    spawn: true,
    started: NOW,
    step: 0,
    stepStarted: UNSERVED,
    steps: [],
    target: 'web',
};

type Stood = {
    readonly ask: (running: readonly string[]) => void;
    readonly quits: () => number;
    readonly quitted: Promise<undefined>;
    readonly shell: Shell;
};

// value: a shell of the app named Spwn Next that holds an engine: it tells the window each quit the proof has it `ask`,
// value: counts each quit it is handed, and is `quitted` once handed the first.
function stood(): Stood {
    let quits = 0;
    const hearing = new Set<(running: readonly string[]) => void>();
    const first = Promise.withResolvers<undefined>();
    return {
        quitted: first.promise,
        ask: (running) => {
            for (const heard of hearing) {
                heard(running);
            }
        },
        quits: () => quits,
        shell: {
            allow: () => undefined,
            app: 'Spwn Next',
            drawn: () => undefined,
            keep: () => undefined,
            kept: () => undefined,
            quit: () => {
                quits += 1;
                first.resolve(undefined);
            },
            quitting: (heard) => {
                hearing.add(heard);
                return () => {
                    hearing.delete(heard);
                };
            },
            system: 'macos',
        },
    };
}

function read(value: readonly Operation[]): Read<readonly Operation[]> {
    return { at: NOW, kept: false, kind: 'read', value };
}

type Held = { readonly fleet: Fleet; readonly say: (operations: readonly Operation[]) => void };

// value: the calm fleet of the demo, holding the operations the proof has it `say`, none at first.
function holding(first: readonly Operation[]): Held {
    const hearing = new Set<(read: Read<readonly Operation[]>) => void>();
    return {
        fleet: {
            ...fleetOf('calm'),
            operations: (heard) => {
                hearing.add(heard);
                heard(read(first));
                return () => {
                    hearing.delete(heard);
                };
            },
        },
        say: (operations) => {
            for (const heard of hearing) {
                heard(read(operations));
            }
        },
    };
}

function Machines(): ReactElement {
    return <h1>Machines</h1>;
}

const PAGES: readonly PageModule[] = [{ Page: Machines, routes: ['machines'] }];

function drawn(fleet: Fleet, shell?: Shell): ReactElement {
    globalThis.history.replaceState(null, '', '#/machines');
    return (
        <Overlaid
            clock={() => NOW}
            fleet={fleet}
            pages={PAGES}
            {...(shell === undefined ? {} : { shell })}
            tabs={[]}
        />
    );
}

const SAID =
    'Making web is in progress. Quitting now cancels it; if you wait, Spwn Next quits by itself once it finishes.';

describe('quitting', () => {
    test('the question names each operation that runs, and the app that quits (amendment 162)', () => {
        // Given - one operation that runs, then two
        const one = quittingSaid(['Making web'], 'Spwn Next');
        const two = quittingSaid(['Fetching ubuntu', 'Making web'], 'Spwn');

        // Then - each is named, in the name of the app
        expect([one, two]).toStrictEqual([
            SAID,
            '2 operations are in progress: Fetching ubuntu, Making web. Quitting now cancels them; if you wait, Spwn quits by itself once they finish.',
        ]);
    });

    test('a quit while an operation runs is asked, opens on Wait, and only Cancel and quit quits', async () => {
        // Given - a window that holds one operation, over a shell that holds an engine
        const on = stood();
        const held = holding([MAKING]);
        const counts: number[] = [];

        // When - Quit is asked while it runs, the owner leaves the question, is asked again, and says to cancel and quit
        await component.render(drawn(held.fleet, on.shell), async (visitor) => {
            await visitor.see(heading('Machines'));
            on.ask(['Making web']);
            await visitor.see(heading('Quit Spwn Next?'));
            await visitor.see(content(SAID));
            await visitor.see(focused(button(QUITTING.wait)));
            await visitor.press('Escape');
            await visitor.gone(heading('Quit Spwn Next?'));
            counts.push(on.quits());
            on.ask(['Making web']);
            await visitor.click(button(QUITTING.cancel));
            await visitor.gone(heading('Quit Spwn Next?'));
            counts.push(on.quits());
        });

        // Then - leaving quit nothing, and the yes quit once
        expect(counts).toStrictEqual([0, 1]);
    });

    test('a quit the owner waits for is handed to the shell once the last operation the window holds ends', async () => {
        // Given - a window that holds one operation, and a quit asked while it runs
        const on = stood();
        const held = holding([MAKING]);
        const counts: number[] = [];

        // When - the owner waits, then the operation ends
        await component.render(drawn(held.fleet, on.shell), async (visitor) => {
            await visitor.see(heading('Machines'));
            on.ask(['Making web']);
            await visitor.click(button(QUITTING.wait));
            await visitor.gone(heading('Quit Spwn Next?'));
            counts.push(on.quits());
            held.say([{ ...MAKING, ended: NOW + 1000 }]);
            await on.quitted;
        });

        // Then - nothing quit while it ran, and Spwn quit by itself, once, when it ended
        expect([counts, on.quits()]).toStrictEqual([[0], 1]);
    });

    test('a quit waited for while the window holds nothing running never quits on its own', async () => {
        // Given - a window that holds no operation, told of a quit that waits on one it does not hold
        const on = stood();
        const held = holding([]);

        // When - the owner waits, and the window hears its operations again
        await component.render(drawn(held.fleet, on.shell), async (visitor) => {
            await visitor.see(heading('Machines'));
            on.ask(['Making web']);
            await visitor.click(button(QUITTING.wait));
            await visitor.gone(heading('Quit Spwn Next?'));
            held.say([]);
            await visitor.see(heading('Machines'));
        });

        // Then - nothing quit
        expect(on.quits()).toBe(0);
    });

    test('a window whose shell holds no engine asks nothing', async () => {
        // Given - a window over no shell
        const held = holding([MAKING]);

        // When - it is drawn
        const result = await component.render(drawn(held.fleet), async (visitor) => {
            await visitor.see(heading('Machines'));
        });

        // Then - no question is drawn
        expect(result.html.text).not.toContain('role="alertdialog"');
    });
});
