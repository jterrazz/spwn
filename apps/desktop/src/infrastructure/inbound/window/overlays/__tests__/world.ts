import { button, focused } from '@jterrazz/test';

import type { Fleet } from '../../../../../application/fleet/gateway.ts';
import type { Follow, Read } from '../../../../../application/fleet/read.ts';
import { fixtureFleet } from '../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../outbound/fixture/world.ts';
import { aroundOf } from '../read.ts';
import type { Around } from '../read.ts';
import { STANDS } from '../standing.ts';

// value: the instant every proof of the new window is drawn at (the harness's CLOCK).
export const NOW = Date.parse('2026-12-13T10:00:00Z');

export function fleetOf(variant: Variant = 'drawn'): Fleet {
    return fixtureFleet({
        timer: {
            after: (ms, then) => {
                const waiting = globalThis.setTimeout(then, ms);
                return () => {
                    globalThis.clearTimeout(waiting);
                };
            },
            now: () => new Date(NOW),
        },
        variant,
    });
}

function heardOnce<T>(follow: Follow<T>): Read<T> {
    let got: Read<T> = { kind: 'waiting' };
    const stop = follow((read) => {
        got = read;
    });
    stop();
    return got;
}

// value: what the overlays read of a fixture fleet, read once, with the Machinefile of the machine open when one is.
export function aroundIn(fleet: Fleet, open?: string): Around {
    return aroundOf(
        {
            ...(open === undefined ? {} : { machinefile: heardOnce(fleet.machinefile(open)) }),
            devices: heardOnce(fleet.devices),
            extensions: heardOnce(fleet.extensions),
            images: heardOnce(fleet.images),
            leftovers: heardOnce(fleet.leftovers),
            library: heardOnce(fleet.library),
            needs: heardOnce(fleet.needs),
            operations: heardOnce(fleet.operations),
            rules: heardOnce(fleet.rules),
        },
        NOW,
        fleet.usual,
    );
}

// value: a clipboard local to one rendering, restored even if the visitor fails.
export async function copying<T>(
    written: string[],
    takes: boolean,
    draw: () => Promise<T>,
): Promise<T> {
    const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
            writeText: async (line: string): Promise<void> => {
                written.push(line);
                await Promise.resolve();
                if (!takes) {
                    throw new Error('refused');
                }
            },
        },
    });
    try {
        return await draw();
    } finally {
        if (clipboard === undefined) {
            Reflect.deleteProperty(navigator, 'clipboard');
        } else {
            Object.defineProperty(navigator, 'clipboard', clipboard);
        }
    }
}

/** Cancel once it has the focus, which moves just after the words of a question are drawn, not with them. */
export const CANCEL_HELD = focused(button('Cancel', { exact: false }));

/** The sheet on top, shown for as long as a Return must wait to answer it. */
export async function stood(): Promise<void> {
    await new Promise((resolve) => {
        setTimeout(resolve, STANDS + 50);
    });
}
