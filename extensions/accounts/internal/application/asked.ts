import type { Machine } from '@spwn/core/extension';

import { expired } from '../domain/signin.ts';
import type { State } from '../domain/signin.ts';

// value: how many hours of the day one answer may stand for the check, counted from midnight: each one asks its
// service over the network. A sign-in that ends is known by the end of them, or when the accounts are listed.
const hours = 4;

// value: when each provider last answered on each machine, in the memory of the process: an engine that opens asks.
export class Asked {
    readonly #at = new Map<string, string>();

    // invariant: an expired sign-in is never held, so the need leaves at the first reading after it is signed in again.
    keep(machine: Machine, service: string, state: State): void {
        if (state === expired) {
            this.forget(machine, service);
            return;
        }
        this.#at.set(keyOf(machine, service), machine.now());
    }

    // value: a sign-in or a sign-out was asked: the check asks the provider again.
    forget(machine: Machine, service: string): void {
        this.#at.delete(keyOf(machine, service));
    }

    // invariant: a clock set back makes it due, so no answer outlives its hours.
    due(machine: Machine, service: string): boolean {
        const last = this.#at.get(keyOf(machine, service));
        const now = machine.now();
        return last === undefined || now < last || spanOf(now) !== spanOf(last);
    }
}

function keyOf(machine: Machine, service: string): string {
    return JSON.stringify([machine.name(), service]);
}

// value: the day and the hours of it a moment falls in, read from the moment as it is written.
function spanOf(at: string): string {
    const hour = Number(at.slice(11, 13));
    return `${at.slice(0, 10)} ${String(Math.floor(hour / hours))}`;
}
