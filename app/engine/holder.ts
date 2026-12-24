import { turn } from './held.ts';
import type { Key } from './held.ts';
import type { Holder } from './locks.ts';
import { stamped } from './stamped.ts';

// value: the label of an act, its name then the guests its keys name, never its raw input (JUDGEMENT-2026-12-05
// section 1.4, the registry).
export function labelOf(name: string, keys: readonly Key[]): string {
    const guests = keys
        .filter((key) => key.name.startsWith('guest:'))
        .map((key) => key.name.slice('guest:'.length));
    return guests.length === 0 ? name : `${name} of ${guests.join(', ')}`;
}

// value: whether keys take the turn exclusive, as every act does that is not narrowed out of it.
export function turning(keys: readonly Key[]): boolean {
    return keys.some((key) => key.name === turn && !key.shared);
}

// value: the step of an operation that waits for its keys, by the act that holds them.
export function waitingFor(holder: Holder | undefined): string {
    return `wait for ${holder?.label ?? holder?.name ?? 'another act'}`;
}

// value: what a call that waited its bound is told: what holds what it waits for, since when, and how long it waited.
export function waited(holder: Holder | undefined, grace: number): string {
    const held =
        holder === undefined
            ? 'another call holds the engine'
            : `${holder.name} holds the engine since ${stamped(holder.since)}`;
    return `${held}, and this call waited ${String(grace)} ms for it`;
}
