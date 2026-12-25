import type { Machine } from '@spwn/core/extension';

import { expired, unread } from '../domain/signin.ts';
import type { State } from '../domain/signin.ts';

// value: how many hours of the day one answer may stand for the check, counted from midnight: each one asks its
// service over the network.
const hours = 4;
// value: the minutes before a provider that was not read is asked again: the first wait, doubled each time, and the
// longest.
const soon = 5;
const longest = 60;

// value: what is held of a provider on a machine: the last state it said, when it was last asked by the machine's
// clock, none when it is to be asked again, and how many times in a row it was not read.
type Held = {
    readonly at: string | undefined;
    readonly state: State | undefined;
    readonly unread: number;
};

// value: what each provider last answered on each machine, in the memory of the process: an engine that opens asks.
export class Asked {
    readonly #held = new Map<string, Held>();

    // invariant: an answer that was not read, as one with no network, never stands for one: the state said before it
    // stays, and the provider is asked again after a short wait. A program gone from the machine leaves no state.
    keep(machine: Machine, service: string, state: State, gone: boolean): void {
        const key = keyOf(machine, service);
        const at = machine.now();
        if (state !== unread) {
            this.#held.set(key, { at, state, unread: 0 });
            return;
        }
        const before = this.#held.get(key);
        const times = (before?.unread ?? 0) + (this.due(machine, service) ? 1 : 0);
        this.#held.set(key, {
            at: times === before?.unread ? before.at : at,
            state: gone ? undefined : before?.state,
            unread: times,
        });
    }

    // value: a sign-in or a sign-out was asked: the provider is asked at the next reading, and its state stays till then.
    again(machine: Machine, service: string): void {
        const key = keyOf(machine, service);
        this.#held.set(key, { at: undefined, state: this.#held.get(key)?.state, unread: 0 });
    }

    // invariant: a clock set back, or another day, makes it due. An expired sign-in that was read is always due, so the
    // need leaves at the first reading after it is signed in again.
    due(machine: Machine, service: string): boolean {
        const held = this.#held.get(keyOf(machine, service));
        const now = machine.now();
        if (held?.at === undefined || now < held.at || dayOf(now) !== dayOf(held.at)) {
            return true;
        }
        const since = minuteOf(now) - minuteOf(held.at);
        if (held.unread > 0) {
            return since >= Math.min(longest, soon * 2 ** (held.unread - 1));
        }
        return held.state === expired || spanOf(now) !== spanOf(held.at);
    }

    // value: whether the last state the provider said is an expired sign-in.
    expired(machine: Machine, service: string): boolean {
        return this.#held.get(keyOf(machine, service))?.state === expired;
    }
}

function keyOf(machine: Machine, service: string): string {
    return JSON.stringify([machine.name(), service]);
}

function dayOf(at: string): string {
    return at.slice(0, 10);
}

// value: the minute of its day a moment falls in, read from the moment as it is written.
function minuteOf(at: string): number {
    return Number(at.slice(11, 13)) * 60 + Number(at.slice(14, 16));
}

function spanOf(at: string): number {
    return Math.floor(minuteOf(at) / (hours * 60));
}
