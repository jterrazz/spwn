import { servedOf } from '../../../../../application/fleet/read.ts';
import { freeMemory } from '../../../../../application/fleet/rules.ts';
import { givenOf, sumOf } from '../../parts/given.ts';
import type { Around, Body } from './body.ts';

// invariant: what is not read is said unknown and never 0, and a Mac where nothing runs has no sum to say: the same
// invariant: answers as its card on the Command post, which draws this same bar.
export function roomOf(around: Around): Body | undefined {
    const { device } = around.seat;
    const memory = servedOf(device.memory);
    const given = givenOf(device, around.operations);
    if (memory === undefined || given === undefined) {
        return undefined;
    }
    const free = device.reach === 'ok' ? freeMemory(device, around.operations) : undefined;
    const { kept, over, parts } = given;
    const sum = free === undefined ? given.sum : sumOf(free, 'free', memory);
    if (sum === undefined && parts.length === 0 && kept === undefined) {
        return given.idle === true ? undefined : { kind: 'figure' };
    }
    return {
        ...(kept === undefined ? {} : { kept: { size: kept.size, width: kept.share * 100 } }),
        kind: 'room',
        ...(over === undefined ? {} : { over }),
        segments: parts.map(({ share, ...one }) => ({ ...one, width: share * 100 })),
        ...(sum === undefined ? {} : { sum }),
    };
}
