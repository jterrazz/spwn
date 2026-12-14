import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Device, Extension } from '../../../../../../application/fleet/model.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';

export function fixture(variant: Variant = 'drawn'): Fleet {
    return fixtureFleet({ timer: { after: () => () => undefined }, variant });
}

// value: what a follow answers first, the fixture answering at once.
export function once<T>(follow: Follow<T>): T {
    let got: T | undefined;
    const stop = follow((read) => {
        if (read.kind === 'read') {
            got = read.value;
        }
    });
    stop();
    if (got === undefined) {
        throw new Error('the fixture answers every read at once');
    }
    return got;
}

export function demo(variant: Variant = 'drawn'): {
    readonly devices: readonly Device[];
    readonly extension: (id: string) => Extension;
} {
    const fleet = fixture(variant);
    const extensions = once(fleet.extensions);
    return {
        devices: once(fleet.devices),
        extension: (id) => {
            const found = extensions.find((one) => one.id === id);
            if (found === undefined) {
                throw new Error(`the demo has the extension ${id}`);
            }
            return found;
        },
    };
}

// value: a read the engine could not answer, never read, with its sentence.
export function unread<T>(said: string): Follow<T> {
    return (heard) => {
        heard({ kind: 'unread', said });
        return () => undefined;
    };
}

// value: a read that has not answered yet.
export function waiting<T>(): Follow<T> {
    return () => () => undefined;
}
