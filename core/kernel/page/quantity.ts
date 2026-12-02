import { bracketed, quoted, wired } from './fields.ts';
import type { Init } from './fields.ts';
import { units } from './words.ts';
import type { Unit } from './words.ts';

// value: a number as the engine gives it, never as a sentence: its value in its unit, the whole it is a part of, the
// things it counts, and the one word said of it.
export type Quantity = {
    readonly note?: string | undefined;
    readonly of?: number | undefined;
    readonly things?: string | undefined;
    readonly unit: Unit;
    readonly value: number;
};

export function quantity(given: Init<Quantity, 'unit'>): Quantity {
    return wired({ value: 0, ...given }, ['note', 'things']);
}

// value: a number over time: its points, the oldest first, the value a full bar stands for, and which measure of the
// page it is, counted from one.
export type Series = {
    readonly ceiling: number;
    readonly measure: number;
    readonly points: readonly number[];
};

export function series(given: Init<Series> = {}): Series {
    return wired({ ceiling: 0, measure: 0, points: [], ...given });
}

export function soundQuantity(held: Quantity): string {
    return units.includes(held.unit)
        ? ''
        : `an amount is in the unit ${quoted(held.unit)}, which is none of ${bracketed(units)}`;
}
