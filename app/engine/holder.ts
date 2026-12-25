import { busy } from '@spwn/core/engine/engine/contract';
import { held } from '@spwn/core/engine/engine/contract/held';
import type { FailureError } from '@spwn/core/kernel/failure/failure';

import { guest, turn } from './held.ts';
import type { Key } from './held.ts';
import type { Blocking } from './locks.ts';
import { stamped } from './stamped.ts';

// value: the label of an act, its name then the guests its keys name, never its raw input (the registry).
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
export function waitingFor(blocking: Blocking | undefined): string {
    const holder = blocking?.holder;
    return `wait for ${holder?.label ?? holder?.name ?? 'another act'}`;
}

// value: the refusal of a call that waited its bound: what holds what it waits for, since when, and how long it waited.
// One that waits for a guest alone is told of that guest, never that the engine takes no call.
export function waited(blocking: Blocking | undefined, grace: number): FailureError {
    const long = `and this call waited ${String(grace)} ms for it`;
    if (blocking === undefined) {
        return busy.of(`another call holds the engine, ${long}`);
    }
    const { holder, key } = blocking;
    const since = stamped(holder.since);
    return key.startsWith(guest(''))
        ? held.of(`${holder.name} holds ${key.slice(guest('').length)} since ${since}, ${long}`)
        : busy.of(`${holder.name} holds the engine since ${since}, ${long}`);
}
