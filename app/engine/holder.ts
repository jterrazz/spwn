import { busy } from '@spwn/core/engine/engine/contract';
import { held } from '@spwn/core/engine/engine/contract/held';
import { DOING, underwayOf } from '@spwn/core/extension/display';
import type { FailureError } from '@spwn/core/kernel/failure/failure';

import { guest, steps, turn } from './keys.ts';
import type { Key } from './keys.ts';
import type { Blocking, Holder } from './locks.ts';
import { signing } from './signing.ts';
import { stamped } from './stamped.ts';

// value: the guest a key names, its own or that of its sign-in; none for a key of the whole engine.
export function guestOf(key: string): string | undefined {
    return [guest(''), signing('')]
        .filter((prefix) => key.startsWith(prefix))
        .map((prefix) => key.slice(prefix.length))[0];
}

// value: the label of an act, its name then the guests its keys name, never its raw input (the registry).
export function labelOf(name: string, keys: readonly Key[]): string {
    const guests = keys.flatMap((key) => guestOf(key.name) ?? []);
    return guests.length === 0 ? name : `${name} of ${guests.join(', ')}`;
}

// value: whether keys take the turn exclusive, as every act does that is not narrowed out of it.
export function turning(keys: readonly Key[]): boolean {
    return keys.some((key) => key.name === turn && !key.shared);
}

// value: an act in words, with the guests it holds for itself, an image without those its copies are made in; none for a
// call no words are known of, as an extension's.
export function saidOf(name: string, keys: readonly Key[]): string {
    const guests = keys.filter((key) => !key.shared).flatMap((key) => guestOf(key.name) ?? []);
    const on = name.startsWith('images.') ? guests.slice(0, 1) : guests;
    return DOING[name] === undefined ? '' : underwayOf(name, on.join(', '));
}

// value: the step of an operation that waits for its keys, by the act it waits for.
// invariant: a person reads that act in words, never under the name of its call; a work of the engine's own has no other
// name than its words.
export function waitingFor({ name, says }: Holder): string {
    if (says === undefined) {
        return `wait for ${name.replace(/,$/u, '')}`;
    }
    return says === '' ? 'wait for another act' : `wait for another act: ${says}`;
}

// value: the refusal of a call that waited its bound: what holds what it waits for, since when, and how long it waited.
// One that waits for a guest alone is told of that guest, never that the engine takes no call; one that waits for every
// machine is told of the act under way on one.
export function waited(blocking: Blocking | undefined, grace: number): FailureError {
    const long = `and this call waited ${String(grace)} ms for it`;
    if (blocking === undefined) {
        return busy.of(`another call holds the engine, ${long}`);
    }
    const { holder, key } = blocking;
    const since = stamped(holder.since);
    const one = guestOf(key);
    if (key === steps) {
        return busy.of(`${holder.label ?? holder.name} is under way since ${since}, ${long}`);
    }
    return one === undefined
        ? busy.of(`${holder.name} holds the engine since ${since}, ${long}`)
        : held.of(`${holder.name} holds ${one} since ${since}, ${long}`);
}
