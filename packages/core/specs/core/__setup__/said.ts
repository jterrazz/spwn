import type { Guests } from './tart.ts';

// value: what the Mac of a proof says of its memory, which every start asks, where the proof says nothing: 64 GB.
const memory = new Map([['/usr/sbin/sysctl -n hw.memsize', '68719476736\n']]);

// value: what a program of the Mac of a proof answers to one line of words; none is a program the proof did not lay.
export const saidOf = ({ says }: Guests, line: string): string | undefined =>
    says?.(line) ?? memory.get(line);
