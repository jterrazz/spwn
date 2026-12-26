import type { Call, Device, Machine } from '../../../../application/fleet/model.ts';
import { isUnserved } from '../../../../application/fleet/read.ts';
import { rowWordOf } from '../../../../application/fleet/underway.ts';
import { list } from '../../../../application/fleet/viewed.ts';
import { seatOf } from './placed.ts';

// value: the acts whose word a machine carries from their press until the machines say what it became.
const SAID: ReadonlySet<string> = new Set([
    'machinefile.apply',
    'machines.delete',
    'machines.edit',
    'machines.restart',
    'machines.start',
    'machines.stop',
]);
const CHECKING = 'Checking…';

type Word = { readonly names: readonly string[]; readonly word: string; done: boolean };

// value: the devices, each machine with the last word said of it.
function wordedOf(devices: readonly Device[], words: readonly Word[]): readonly Device[] {
    if (words.length === 0) {
        return devices;
    }
    const worded = (one: Machine): Machine => {
        const said = words.findLast(
            ({ names }) => names.includes(one.id) || names.includes(one.name),
        );
        return said === undefined ? one : { ...one, doing: said.word };
    };
    return devices.map((device) =>
        isUnserved(device.machines) ? device : { ...device, machines: device.machines.map(worded) },
    );
}

/** What the acts of this window are doing to the machines, by the machine, as a word on its row. */
export type Doing = ReturnType<typeof doingOf>;

// invariant: a word says what was asked, never what a machine is. It leaves at a refusal, or once the machines were read
// invariant: after the act was answered, or could not be: it never stays.
export function doingOf() {
    const words = new Set<Word>();
    const listeners = new Set<() => void>();
    const tell = (): void => {
        for (const listener of listeners) {
            listener();
        }
    };
    function carried(call: Call, word: string | undefined) {
        const seat = seatOf(call.name);
        if (word === undefined || seat === undefined) {
            return { answered: () => undefined, over: () => undefined };
        }
        const mine: Word = { done: false, names: list(call, seat), word };
        words.add(mine);
        tell();
        return {
            answered: () => {
                mine.done = true;
            },
            over: () => {
                if (words.delete(mine)) {
                    tell();
                }
            },
        };
    }
    return {
        begin: (call: Call) =>
            carried(call, SAID.has(call.name) ? rowWordOf(call.name) : undefined),
        check: (call: Call) => carried(call, CHECKING),
        heard: (listener: () => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        on: (devices: readonly Device[]) => wordedOf(devices, [...words]),
        // value: the machines were read, or could not be, since the acts answered.
        settle: () => {
            for (const one of words) {
                if (one.done) {
                    words.delete(one);
                }
            }
        },
    };
}
