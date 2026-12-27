import type { Fleet } from '../../../../../../application/fleet/gateway.ts';
import type { Follow } from '../../../../../../application/fleet/read.ts';
import { fixtureFleet } from '../../../../../outbound/fixture/fleet.ts';
import type { Variant } from '../../../../../outbound/fixture/world.ts';

export function fixture(variant: Variant = 'drawn'): Fleet {
    return fixtureFleet({ timer: { after: () => () => undefined }, variant });
}

// value: a read the engine could not answer, never read, with its sentence.
export function unread<T>(said: string): Follow<T> {
    return (heard) => {
        heard({ kind: 'unread', said });
        return () => undefined;
    };
}

// value: a read that has not answered yet.
export function silent<T>(): Follow<T> {
    return () => () => undefined;
}
