import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Guests as Port } from '../../../composition.ts';

// value: what ends a value on the input of a command, spelled here and never read from the product.
const end = new TextEncoder().encode('=spwn-end');

// value: the machines a proof hands secrets to, each a Linux guest that runs and is proved Spwn's own until the proof says
// otherwise. A command handed an input keeps it under its last word; one with a secret's name alone deletes it; any
// other reads. The real scripts are proved by a real shell in `placing/`.
export class Guests implements Port {
    // value: every word of every command, as the process list and the log of a guest's agent both keep them.
    readonly asked: (readonly string[])[] = [];
    failing: Error | undefined;
    // value: the value each machine holds, by `<machine>/<secret>`.
    readonly holds = new Map<string, Uint8Array>();
    readonly off = new Set<string>();
    // value: every input a command was handed, as the vault left it.
    readonly inputs: Value[] = [];
    status = 0;
    readonly systems = new Map<string, string>();
    readonly unproved = new Set<string>();

    async proved(_context: Context, machine: string): Promise<boolean> {
        return await Promise.resolve(!this.unproved.has(machine));
    }

    async run(
        _context: Context,
        machine: string,
        command: readonly string[],
        input?: Value,
    ): Promise<number> {
        this.asked.push([machine, ...command]);
        this.inputs.push(...(input === undefined ? [] : [input]));
        if (this.failing !== undefined) {
            throw this.failing;
        }
        const secret = command[4];
        if (this.status !== 0 || secret === undefined) {
            return await Promise.resolve(this.status);
        }
        const plain = input?.reveal();
        if (plain === undefined) {
            this.holds.delete(`${machine}/${secret}`);
        } else {
            const whole = plain
                .subarray(plain.length - end.length)
                .every((byte, at) => byte === end[at]);
            if (!whole) {
                return 76;
            }
            this.holds.set(`${machine}/${secret}`, plain.slice(0, plain.length - end.length));
        }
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
        for (const key of this.holds.keys()) {
            if (key.startsWith(`${machine}/`)) {
                this.holds.delete(key);
            }
        }
    }
}
