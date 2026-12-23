import type { Device, Operation } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { gb } from '../../../../application/fleet/said.ts';

// value: one running machine in the bar of its Mac: its colour, its memory in GB and its part of the bar.
export type Part = {
    readonly colour: string;
    readonly name: string;
    readonly share: number;
    readonly size: number;
};

export type Given = {
    readonly kept?: { readonly share: number; readonly size: number };
    readonly parts: readonly Part[];
    // value: what the machines were given, once the memory of each that runs is known. Nobody measures what macOS
    // value: leaves, so no free is said of it. A Mac that says what macOS keeps says what is free instead.
    readonly said?: string;
    readonly total: number;
};

// value: the memory of a Mac by running machine, the throwaways last, as both of its bars draw it.
// invariant: machines given more than the Mac has fill the bar and no more: each part is then of what was given.
export function givenOf(device: Device, operations: readonly Operation[]): Given | undefined {
    const memory = servedOf(device.memory);
    if (memory === undefined) {
        return undefined;
    }
    const kept = servedOf(device.kept);
    const running = (servedOf(device.machines) ?? [])
        .filter(
            (one) =>
                one.power === 'running' ||
                operations.some((act) => act.target === one.id && act.ended === undefined),
        )
        .toSorted((a, b) => Number(a.life === 'temporary') - Number(b.life === 'temporary'));
    const sized = running.flatMap((one) => {
        const size = servedOf(one.memory);
        return size === undefined
            ? []
            : [{ colour: servedOf(one.colour) ?? '--rest', name: one.name, size }];
    });
    const total = sized.reduce((sum, one) => sum + one.size, 0);
    const room = Math.max(memory, total + (kept ?? 0));
    const sums = kept === undefined && sized.length > 0 && sized.length === running.length;
    return {
        ...(sums ? { said: `${gb(total)} given of ${gb(memory)}` } : {}),
        ...(kept === undefined ? {} : { kept: { share: kept / room, size: kept } }),
        parts: sized.map((one) => ({ ...one, share: one.size / room })),
        total,
    };
}
