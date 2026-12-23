import type { Device, Operation } from '../../../../application/fleet/model.ts';
import { servedOf } from '../../../../application/fleet/read.ts';
import { gb, NB } from '../../../../application/fleet/said.ts';

// value: one running machine in the bar of its Mac: its colour, its memory in GB and its part of the bar.
export type Part = {
    readonly colour: string;
    readonly name: string;
    readonly share: number;
    readonly size: number;
};

// value: an amount of a Mac's memory in words, `24` and `GB given of 64 GB`, for a page that draws the figure larger.
export type Sum = { readonly figure: string; readonly unit: string };

export type Given = {
    // value: the machines are read and none of them runs, which is not the same as nothing read.
    readonly idle?: true;
    readonly kept?: { readonly share: number; readonly size: number };
    // value: the machines that run were given more than the Mac has, by the figures a person reads.
    readonly over?: true;
    readonly parts: readonly Part[];
    // value: what the machines were given, once at least one runs and the memory of each that runs is known. Nobody
    // value: measures what macOS leaves, so no free is worked out of it.
    readonly sum?: Sum;
};

export const OVER = 'More than this Mac has';

export function sumOf(size: number, word: 'free' | 'given', memory: number): Sum {
    const [figure = '', unit = ''] = gb(size).split(NB);
    return { figure, unit: `${unit} ${word} of ${gb(memory)}` };
}

// invariant: a machine keeps its colour, so where two alike would touch, it is the segment that moves: a later one is
// invariant: put between them, or goes to the last place where it touches none like it.
function apart(parts: readonly Part[]): readonly Part[] {
    const placed: Part[] = [];
    for (const one of parts) {
        const alike = (at: number): boolean => placed[at]?.colour === one.colour;
        const touching = placed.findIndex(
            ({ colour }, at) => at > 0 && colour === placed[at - 1]?.colour && !alike(at),
        );
        const last = [...placed.keys(), placed.length].findLast(
            (at) => !alike(at) && !alike(at - 1),
        );
        placed.splice(touching === -1 ? (last ?? placed.length) : touching, 0, one);
    }
    return placed;
}

// value: the memory of a Mac by running machine, the throwaways last, as both of its bars draw it.
// invariant: machines given more than the Mac has fill the bar and no more: each part is then of what was given.
export function givenOf(device: Device, operations: readonly Operation[]): Given | undefined {
    const memory = servedOf(device.memory);
    if (memory === undefined) {
        return undefined;
    }
    const kept = servedOf(device.kept);
    const machines = servedOf(device.machines);
    const running = (machines ?? [])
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
    const sums = sized.length > 0 && sized.length === running.length;
    return {
        ...(machines !== undefined && running.length === 0 ? { idle: true } : {}),
        ...(kept === undefined ? {} : { kept: { share: kept / room, size: kept } }),
        ...(total > memory && gb(total) !== gb(memory) ? { over: true } : {}),
        parts: apart(sized.map((one) => ({ ...one, share: one.size / room }))),
        ...(sums ? { sum: sumOf(total, 'given', memory) } : {}),
    };
}
