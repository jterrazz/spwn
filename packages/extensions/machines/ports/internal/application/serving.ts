import { thisMac } from '@spwn/core/extension';
import type { Context, Machine } from '@spwn/core/extension';

import { onMac } from '../domain/ports.ts';
import type { Entry } from '../domain/ports.ts';

// value: whether the machine is the Mac the engine runs on, whose beat looks after what it carries to its guests.
export function carrier(machine: Machine): boolean {
    return machine.name() === thisMac;
}

// value: the name of the Mac that serves an entry for its guest, none for an entry the machine serves itself.
export function through(entry: Entry | undefined): string | undefined {
    return entry !== undefined && onMac(entry) ? thisMac : undefined;
}

// invariant: the Mac the engine runs on is the Mac of every guest it reaches, so it is asked of the guest's handle
// and lives as long; none for a machine that is no guest, and none when the Mac cannot be opened.
export async function macOf(context: Context, machine: Machine): Promise<Machine | undefined> {
    if (carrier(machine)) {
        return machine;
    }
    try {
        return await machine.mac?.(context);
    } catch {
        return undefined;
    }
}

// value: who serves an entry: the guest's Mac when it proxies to the guest's address, else the machine itself.
export async function servingOf(
    context: Context,
    machine: Machine,
    entry: Entry,
): Promise<Machine | undefined> {
    return onMac(entry) ? await macOf(context, machine) : machine;
}
