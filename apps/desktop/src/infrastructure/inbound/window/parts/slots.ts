import type { Slot } from '@spwn/components/graphite';

// value: the data slots a machine, or a part of a disk, is drawn in.
export const SLOTS: readonly Slot[] = ['k1', 'k2', 'k3', 'k4', 'k5', 'k6'];

// value: the slot in turn, for what has no colour of its own.
export const slotAt = (at: number): Slot => SLOTS[at % SLOTS.length] ?? 'rest';

// value: the slot of a colour the source serves, `--k2`, or none where it serves none of them.
export function slotNamed(colour: string | undefined): Slot | undefined {
    const named = colour?.replace(/^--/u, '');
    return SLOTS.find((one) => one === named);
}
