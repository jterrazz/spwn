import { readingWithin } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Admin } from '../../../../system/contract/root.ts';
import type { Guests as Port } from '../../../composition.ts';

// value: what ends a value on the input of a command, spelled here and never read from the product.
const end = new TextEncoder().encode('=spwn-end');

// value: the machines a proof hands secrets to, each a Linux guest that runs and is proved Spwn's own until the proof says
// otherwise. A command handed an input keeps it under its last word, in the folder root made there; one that names a secret
// and can end 77 reads whether it is there; any other that names one deletes it; the rest read. The real scripts are
// proved by a real shell in `placing/`.
export class Guests implements Port {
    // value: every word of every command, as the process list and the log of a guest's agent both keep them.
    readonly asked: (readonly string[])[] = [];
    failing: Error | undefined;
    // value: the value each machine holds, by `<machine>/<secret>`.
    readonly holds = new Map<string, Uint8Array>();
    readonly off = new Set<string>();
    // value: the machines whose folder root made since they started, and each step it ran.
    readonly rooms = new Set<string>();
    readonly steps: (readonly [machine: string, step: Admin])[] = [];
    // value: how long each command was given, in milliseconds.
    readonly given: (number | undefined)[] = [];
    rootless = false;
    // value: every input a command was handed, as the vault left it.
    readonly inputs: Value[] = [];
    status = 0;
    readonly systems = new Map<string, string>();
    readonly unproved = new Set<string>();

    async proved(_context: Context, machine: string): Promise<boolean> {
        return await Promise.resolve(!this.unproved.has(machine));
    }

    async rooted(context: Context, machine: string, step: Admin): Promise<void> {
        this.given.push(readingWithin(context));
        this.steps.push([machine, step]);
        this.asked.push([machine, step.command.program, ...(step.command.args ?? [])]);
        if (this.rootless || this.failing !== undefined) {
            throw this.failing ?? new Error('root refused');
        }
        this.rooms.add(machine);
        await Promise.resolve();
    }

    async run(
        context: Context,
        machine: string,
        command: readonly string[],
        input?: Value,
    ): Promise<number> {
        this.given.push(readingWithin(context));
        this.asked.push([machine, ...command]);
        this.inputs.push(...(input === undefined ? [] : [input]));
        if (this.failing !== undefined) {
            throw this.failing;
        }
        const secret = command[4];
        if (this.status !== 0 || secret === undefined) {
            return await Promise.resolve(this.status);
        }
        const at = `${machine}/${secret}`;
        if (input !== undefined) {
            return this.#given(at, input);
        }
        if (command[2]?.includes('exit 77') === true) {
            return this.holds.has(at) ? 0 : 77;
        }
        this.holds.delete(at);
        return 0;
    }

    // value: what a hand-over ends with: no folder root made, a value cut on its way, or the value kept.
    #given(at: string, input: Value): number {
        const plain = input.reveal() ?? new Uint8Array();
        if (![...this.rooms].some((machine) => at.startsWith(`${machine}/`))) {
            return 74;
        }
        const tail = plain.subarray(plain.length - end.length);
        if (!tail.every((byte, index) => byte === end[index])) {
            return 76;
        }
        this.holds.set(at, plain.slice(0, plain.length - end.length));
        return 0;
    }

    async stopped(_context: Context, machine: string): Promise<boolean> {
        return await Promise.resolve(this.off.has(machine));
    }

    async system(_context: Context, machine: string): Promise<string> {
        return await Promise.resolve(this.systems.get(machine) ?? 'linux');
    }

    // value: the machine loses its memory, as one that stops does.
    forget(machine: string): void {
        this.rooms.delete(machine);
        for (const key of this.holds.keys()) {
            if (key.startsWith(`${machine}/`)) {
                this.holds.delete(key);
            }
        }
    }
}
