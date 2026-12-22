import type { Extension } from '../../../../extension/extension.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Plan } from '../../../../kernel/call/meta.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { kept } from '../../../../kernel/secret/screen.ts';
import { noExtension } from '../../contract/extensions.ts';
import type { Reached, Widely } from '../../contract/switches.ts';
import type { Gate } from './active.ts';
import { word } from './chosen.ts';
import type { Decided } from './chosen.ts';
import { deciding, widelyTurned } from './foretold.ts';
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

// value: a choice for every machine: the extension, and what it becomes, none for a removal.
export type Wide = {
    readonly name: string;
    readonly on: boolean | undefined;
};

function whyOf(error: unknown): string {
    return kept(error instanceof Error ? error.message : String(error));
}

// value: one machine as a choice for every machine leaves it, and what stood there before, none when it was not read.
type Foreseen = { readonly before?: boolean | undefined; readonly one: Reached };

// invariant: a machine that has its own choice, or whose file names the extension, is not reached by the one for every
// machine.
function reaches(from = ''): boolean {
    return from === 'all' || from === 'default';
}

function lineOf(name: string, lets: boolean, { before, one }: Foreseen): string {
    const { changes, from, machine, says, state } = one;
    if (changes) {
        return widelyTurned({ lets, machine, name, now: before, on: state === 'on' });
    }
    const stays = state === 'on' || state === 'off' ? `stays ${state}` : state;
    const again =
        lets && state === 'off' && reaches(from)
            ? '; it is asked again to let go of anything it still keeps alive there'
            : '';
    return `${machine}: ${stays}${says === undefined ? '' : `, ${says}`}${again}`;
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

    async #kept(context: Context, machine: string, next: Decided): Promise<string> {
        if (next.from === 'file') {
            const [file] = await this.#given.switches.followed(context, machine);
            return `${file} names it there, and the file wins`;
        }
        return reaches(next.from)
            ? `by ${deciding(next.from)}`
            : `${deciding(next.from)} is kept`;
    }

    // invariant: one machine is read on its own: one that cannot be read is said so with why, and hides no other.
    async #machine(context: Context, wide: Wide, machine: string): Promise<Foreseen> {
        const { gate, parts, switches } = this.#given;
        const { name, on } = wide;
        try {
            const part = parts.find((one) => one.name === name);
            if (part !== undefined && !(await standsOn(gate, context, part, machine))) {
                const says = 'it does not run on that kind of machine';
                return { one: { changes: false, machine, says, state: 'absent' } };
            }
            const next = await switches.decided(context, machine, name, { level: 'all', on });
            const before = await this.#before(context, machine, name);
            const now = { from: next.from, machine, state: word(next.on) };
            if (before !== next.on) {
                return { before, one: { ...now, changes: true } };
            }
            const says = await this.#kept(context, machine, next);
            return { before, one: { ...now, changes: false, says } };
        } catch (error) {
            return { one: { changes: false, machine, says: whyOf(error), state: 'unread' } };
        }
    }

    // value: what a choice for every machine does on each, This Mac first where this computer is one.
    async #foreseen(context: Context, wide: Wide): Promise<readonly Foreseen[]> {
        const { machines, switches } = this.#given;
        if (!switches.holds(wide.name)) {
            throw noExtension.of(wide.name);
        }
        const names = await machines(context);
        return await Promise.all(
            names.map(async (machine) => await this.#machine(context, wide, machine)),
        );
    }

    // value: the linked Macs a choice leaves out, or why they are not read.
    async #beyond(context: Context): Promise<Pick<Widely, 'beyond' | 'says'>> {
        try {
            return { beyond: [...(await this.#given.linked(context))] };
        } catch (error) {
            return { beyond: [], says: `the linked Macs are not read: ${whyOf(error)}` };
        }
    }

    async foretold(context: Context, wide: Wide): Promise<Plan> {
        const { name, on } = wide;
        const foreseen = await this.#foreseen(context, wide);
        const { beyond, says } = await this.#beyond(context);
        const lets = this.#given.parts.some((one) => one.name === name && one.leaves !== undefined);
        return {
            steps: [
                ...foreseen.map((one) => lineOf(name, lets, one)),
                ...beyond.map((mac) => `${mac}: left out, a linked Mac keeps its own choices`),
                ...(says === undefined ? [] : [says]),
            ],
            writes: [`${deciding('all')}, ${name}: ${on === undefined ? 'removed' : word(on)}`],
        };
    }

    // invariant: a machine the choice leaves off lets go of what the extension keeps alive there. One that could not is
    // answered with why, as a change of a setting for every machine is, and hides nothing of the others.
    async #letGo(context: Context, name: string, one: Reached): Promise<Reached> {
        const part = this.#given.parts.find((held) => held.name === name);
        if (part?.leaves === undefined || one.state !== 'off' || !reaches(one.from)) {
            return one;
        }
        try {
            await part.leaves(context, await this.#given.opened(part)(context, one.machine));
            return one;
        } catch (error) {
            const held = `it is off, and may still hold what it kept alive there: ${whyOf(error)}. The same command asks it again`;
            return { ...one, held };
        }
    }

    // invariant: a choice for every machine is one row, so no machine's own choice and no file is touched. Each machine
    // it leaves off is then asked to let go, in turn, whatever the others did.
    async choose(context: Context, wide: Wide): Promise<Widely> {
        const { name, on } = wide;
        const foreseen = await this.#foreseen(context, wide);
        const beyond = await this.#beyond(context);
        await this.#given.switches.chosen.keep(context, 'all', { machine: '', name }, on);
        const machines: Reached[] = [];
        for (const { one } of foreseen) {
            machines.push(await this.#letGo(context, name, one));
        }
        return { ...beyond, machines };
    }
}
