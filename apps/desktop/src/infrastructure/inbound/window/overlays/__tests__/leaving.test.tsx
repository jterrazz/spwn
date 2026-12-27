import { button, clock, component } from '@jterrazz/test';
import { describe, expect, test } from 'vitest';

import type { Fleet, Ran } from '../../../../../application/fleet/gateway.ts';
import { LEAVES_MS } from '../leaving.tsx';
import { useResults } from '../results.tsx';
import { fleetOf } from './world.ts';

const CALL = { inputs: { name: 'tour-h3' }, name: 'machines.delete' };
const LEADING = { images: undefined, perform: () => undefined };

function Page({ source }: { readonly source: Fleet }) {
    const [fleet, result] = useResults(source);
    return (
        <>
            <button
                onClick={() => {
                    void fleet.run(CALL, { kind: 'yes' });
                }}
                type="button"
            >
                Delete
            </button>
            {result(LEADING)}
        </>
    );
}

const notice = (): HTMLElement | null =>
    document.querySelector('aside[aria-label="Action result"]');

// value: an event as React hears it, told whether or not the page of the test is in front: what enters and leaves is
// value: told by what it crossed.
const tell = (type: string): void => {
    const event = type.startsWith('pointer') ? PointerEvent : FocusEvent;
    notice()?.dispatchEvent(new event(type, { bubbles: true, relatedTarget: document.body }));
};

// value: one turn of the page: React draws a result and a pointer in a later task, which a stopped clock never runs.
const turn = async (): Promise<void> => {
    const { port1, port2 } = new MessageChannel();
    const heard = new Promise<void>((resolve) => {
        port1.addEventListener('message', () => {
            resolve();
        });
    });
    port1.start();
    port2.postMessage(null);
    await heard;
    port1.close();
};

const wait = (ms: number) => async (): Promise<void> => {
    await clock.advance(ms);
};

// value: the window covered by another, or seen again.
const covered = (now: boolean) => (): void => {
    document.documentElement.classList.toggle('window-paused', now);
    document.dispatchEvent(new Event('spwn-window-change'));
};

const DONE = { kind: 'done', said: 'Deleted tour-h3' } as const;

// value: whether the notice of a result is there after each of these, from the moment it is drawn.
async function stays(
    ran: Ran,
    looks: readonly (() => Promise<void> | void)[],
): Promise<readonly boolean[]> {
    const seen: boolean[] = [];
    const source: Fleet = { ...fleetOf(), run: async () => await Promise.resolve(ran) };
    await component.render(<Page source={source} />, async (visitor) => {
        await visitor.see(button('Delete'));
        using scheduler = clock.run('2026-12-06T10:00:00Z');
        document.querySelector('button')?.click();
        await turn();
        await clock.advance(0);
        await turn();
        for (const look of looks) {
            await look();
            await turn();
            await clock.advance(0);
            seen.push(notice() !== null);
        }
    });
    return seen;
}

describe('leaving', () => {
    test('a success leaves by itself, and a refusal stays', async () => {
        // Given - the same act done, then refused
        const looks = [wait(LEAVES_MS - 1), wait(1), wait(LEAVES_MS * 10)];

        // Then - one goes at its time and leaves no timer, the other is there until it is dismissed
        await expect(stays(DONE, looks)).resolves.toStrictEqual([true, false, false]);
        await expect(stays({ kind: 'refused', said: 'It runs.' }, looks)).resolves.toStrictEqual([
            true,
            true,
            true,
        ]);
    });

    test('a success stays while it is pointed at or holds the focus, then leaves', async () => {
        // Given - a pointer that enters and leaves, then a focus that comes and goes
        const pointed = [
            () => {
                tell('pointerover');
            },
            wait(LEAVES_MS * 10),
            () => {
                tell('pointerout');
            },
            wait(LEAVES_MS),
        ];
        const focused = [
            () => {
                tell('focusin');
            },
            wait(LEAVES_MS * 10),
            () => {
                tell('focusout');
            },
            wait(LEAVES_MS),
        ];

        // Then - never from under either
        await expect(stays(DONE, pointed)).resolves.toStrictEqual([true, true, true, false]);
        await expect(stays(DONE, focused)).resolves.toStrictEqual([true, true, true, false]);
    });

    test('a success that still offers an act stays', async () => {
        // Given - an act done that leads on to another
        const offer = { call: CALL, verb: 'Delete the other' };

        // Then - it is there until it is answered
        await expect(stays({ ...DONE, offer }, [wait(LEAVES_MS * 10)])).resolves.toStrictEqual([
            true,
        ]);
    });

    test('a success waits while nobody sees the window, then leaves in its own time', async () => {
        // Given - a window covered, then seen again
        const looks = [
            covered(true),
            wait(LEAVES_MS * 10),
            covered(false),
            wait(LEAVES_MS - 1),
            wait(1),
        ];

        // Then - it is still there to be read
        await expect(stays(DONE, looks)).resolves.toStrictEqual([true, true, true, true, false]);
    });
});
