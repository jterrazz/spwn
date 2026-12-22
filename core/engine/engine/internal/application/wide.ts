import type { Extension } from '../../../../extension/extension.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Plan } from '../../../../kernel/call/meta.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import { noExtension } from '../../contract/extensions.ts';
import { notLetGo } from '../../contract/switches.ts';
import type { Reached, Widely } from '../../contract/switches.ts';
import type { Gate } from './active.ts';
import { levels, word } from './chosen.ts';
import type { Decided, Level } from './chosen.ts';
import { deciding } from './foretold.ts';
import { standsOn } from './kind.ts';
import type { Switches } from './switches.ts';

// value: what a choice for several machines is made with: the parts and their handles, the gate, the switches, the
// machines of this engine, and the Macs linked to this one, whose own engines keep their choices.
export type Around = {
    readonly gate: Gate;
    readonly linked: (context: Context) => Promise<readonly string[]>;
    readonly machines: (context: Context) => Promise<readonly string[]>;
    readonly opened: (part: Extension) => (context: Context, machine: string) => Promise<Machine>;
    readonly parts: readonly Extension[];
    readonly switches: Switches;
};

// value: a choice for several machines: how far it reaches, the extension, and what it becomes, none for a removal.
export type Wide = {
    readonly level: Exclude<Level, 'switch'>;
    readonly name: string;
    readonly on: boolean | undefined;
};

function whyOf(error: unknown): string {
    return kept(error instanceof Error ? error.message : String(error));
}

const nearestFirst: readonly string[] = levels;

// invariant: a machine that has a nearer choice, or whose file names the extension, is not reached by a wider one.
function reaches(level: Level, from = ''): boolean {
    const at = nearestFirst.indexOf(from);
    return from === 'default' || at >= nearestFirst.indexOf(level);
}

function lineOf(name: string, one: Reached): string {
    if (one.changes) {
        return `${one.machine}: ${name} turns ${one.state}`;
    }
    const stays = one.state === 'on' || one.state === 'off' ? `stays ${one.state}` : one.state;
    return `${one.machine}: ${stays}${one.says === undefined ? '' : `, ${one.says}`}`;
}

export class Widening {
    readonly #given: Around;

    constructor(given: Around) {
        this.#given = given;
    }

    async #before(context: Context, machine: string, name: string): Promise<boolean | undefined> {
        try {
            const { on } = await this.#given.switches.decided(context, machine, name);
            return on;
        } catch {
            return undefined;
        }
    }

    async #kept(context: Context, machine: string, wide: Wide, next: Decided): Promise<string> {
        if (next.from === 'file') {
            const [file] = await this.#given.switches.followed(context, machine);
            return `${file} names it there, and the file wins`;
        }
        return reaches(wide.level, next.from)
            ? `by ${deciding(next.from)}`
            : `${deciding(next.from)} is kept`;
    }

    // invariant: one machine is read on its own: one that cannot be read is said so with why, and hides no other.
    async #machine(context: Context, wide: Wide, machine: string): Promise<Reached> {
        const { gate, parts, switches } = this.#given;
        const { level, name, on } = wide;
        try {
            const part = parts.find((one) => one.name === name);
            if (part !== undefined && !(await standsOn(gate, context, part, machine))) {
                const says = 'it does not run on that kind of machine';
                return { changes: false, machine, says, state: 'absent' };
            }
            const next = await switches.decided(context, machine, name, { level, on });
            const changes = (await this.#before(context, machine, name)) !== next.on;
            const { from } = next;
            return changes
                ? { changes, from, machine, state: word(next.on) }
                : {
                      changes,
                      from,
                      machine,
                      says: await this.#kept(context, machine, wide, next),
                      state: word(next.on),
                  };
        } catch (error) {
            return { changes: false, machine, says: whyOf(error), state: 'unread' };
        }
    }

    // value: what a choice for several machines does on each, This Mac first where this computer is one, and the linked Macs it leaves out.
    async #foreseen(context: Context, wide: Wide): Promise<Widely> {
        const { linked, machines, switches } = this.#given;
        if (!switches.holds(wide.name)) {
            throw noExtension.of(wide.name);
        }
        const names = await machines(context);
        const read = await Promise.all(
            names.map(async (machine) => await this.#machine(context, wide, machine)),
        );
        try {
            return { beyond: [...(await linked(context))], machines: read };
        } catch (error) {
            return {
                beyond: [],
                machines: read,
                says: `the linked Macs are not read: ${whyOf(error)}`,
            };
        }
    }

    async foretold(context: Context, wide: Wide): Promise<Plan> {
        const { beyond, machines, says } = await this.#foreseen(context, wide);
        const { level, name, on } = wide;
        return {
            steps: [
                ...machines.map((one) => lineOf(name, one)),
                ...beyond.map((mac) => `${mac}: left out, a linked Mac keeps its own choices`),
                ...(says === undefined ? [] : [says]),
            ],
            writes: [`${deciding(level)}, ${name}: ${on === undefined ? 'removed' : word(on)}`],
        };
    }

    // invariant: a choice for several machines is one row, so no machine's own choice and no file is touched. What
    // the extension keeps alive is then let go on each machine the choice leaves it off, each tried whatever the
    // others did, and those that did not are named: the same ask tries them again.
    async choose(context: Context, wide: Wide): Promise<Widely> {
        const answer = await this.#foreseen(context, wide);
        const { level, name, on } = wide;
        await this.#given.switches.chosen.keep(context, level, { machine: '', name }, on);
        const part = this.#given.parts.find((one) => one.name === name);
        const { leaves } = part ?? {};
        if (part === undefined || leaves === undefined) {
            return answer;
        }
        const failures: string[] = [];
        for (const { from, machine, state } of answer.machines) {
            if (state !== 'off' || !reaches(level, from)) {
                continue;
            }
            try {
                await leaves(context, await this.#given.opened(part)(context, machine));
            } catch (error) {
                failures.push(`${machine}: ${whyOf(error)}`);
            }
        }
        if (failures.length > 0) {
            throw notLetGo.because(name, new Error(failures.join('; ')));
        }
        return answer;
    }
}
