import { busy } from '@spwn/core/engine/engine/contract';
import { held } from '@spwn/core/engine/engine/contract/held';
import { DOING, underwayOf } from '@spwn/core/extension/display';
import type { FailureError } from '@spwn/core/kernel/failure/failure';

import { guest, turn } from './keys.ts';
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

// value: what an act waits for, in words.
// invariant: a person reads that act in words, never under the name of its call; a work of the engine's own has no other
// name than its words.
function actOf({ name, says }: Holder): string {
    if (says === undefined) {
        return name.replace(/,$/u, '');
    }
    return says === '' ? 'another act' : `another act: ${says}`;
}

// value: the step of an operation that waits for its keys, by the act it waits for.
export function waitingFor(holder: Holder): string {
    return `wait for ${actOf(holder)}`;
}

// value: the refusal of a call that waited its bound: the act it was shown it waited for, in the same words, since when,
// and how long it waited. One that waits for a guest alone is told how to end that act, never that the engine takes no
// call.
export function waited(blocking: Blocking | undefined, grace: number): FailureError {
    const long = `and this call waited ${String(grace)} ms for it`;
    if (blocking === undefined) {
        return busy.of(`another act is under way, ${long}`);
    }
    const { holder, key } = blocking;
    const said = `${actOf(holder)}, under way since ${stamped(holder.since)}, ${long}`;
    return guestOf(key) === undefined ? busy.of(said) : held.of(said);
}
