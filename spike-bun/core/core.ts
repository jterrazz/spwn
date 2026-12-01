import { automations } from '../extensions/automations/extension.js';
import { calls as hosted, NoMachine } from './engine/host/host.js';
import type { Open } from './engine/host/host.js';
import { calls as remembered } from './engine/memory/memory.js';
import type { Shelf, Store } from './engine/memory/memory.js';
import type { Room } from './engine/system/child.js';
import { far, here } from './engine/system/local.js';
import { released, ThisMac } from './extension/extension.js';
import type { Extension } from './extension/extension.js';
import { bind } from './kernel/call.js';
import type { Declaration, Handler } from './kernel/call.js';
import { of } from './kernel/failure.js';
import { machines } from './machine/machines.js';
import type { Fleet } from './machine/machines.js';

// value: the one list of the extensions this trial composes.
export const extensions: readonly Extension[] = [automations];

// value: what the released Spwn holds on this host, as the engine hands it: the openings of its jobs' labels, and the
// machines it runs.
export type World = {
    readonly labels: readonly string[];
    readonly machines: Readonly<Record<string, string>>;
    readonly room: Room;
};

export type Status = { open: boolean; calls: number; machines: string[] };

export const StatusOf: Declaration<Status> = {
    errors: [],
    example: 'status',
    inputs: [],
    name: 'engine.status',
    summary: 'Say whether Spwn is open, and what it holds.',
};

// value: the stores of this trial: the acts asked of the engine, which a reset empties.
export const stores: readonly Store[] = [{ name: 'engine.asked', refilled: true }];

// invariant: the program is composed here, once: its calls are the bricks' and every extension's, each extension
// handed the machine its call names and nothing else. Every machine the released Spwn runs is held by it, This Mac
// among them once it runs any.
export function composed(world: World, shelf: Shelf | undefined): Handler[] {
    const names = Object.keys(world.machines);
    const held = released(world.labels, names.length > 0);
    const fleet: Fleet = new Map(
        names.map((name) => [name, { held: true, state: world.machines[name] ?? '' }]),
    );
    const open: Open = async (_asked, machine) => {
        if (machine === ThisMac) {
            return await Promise.resolve(here(world.room, held));
        }
        if (!fleet.has(machine)) {
            throw of(NoMachine, machine);
        }
        return await Promise.resolve(far(world.room, machine, held));
    };
    const listed: Handler[] = [];
    listed.push(
        bind(StatusOf, (): Status => ({
            open: shelf !== undefined,
            calls: listed.length,
            machines: names,
        })),
        ...remembered(shelf, stores),
        ...machines(fleet),
        ...extensions.flatMap((one) => hosted(one, open)),
    );
    return listed;
}

export const excepted: Readonly<Record<string, string>> = { reset: 'memory.reset' };
