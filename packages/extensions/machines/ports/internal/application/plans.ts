import type { Context, Machine } from '@spwn/core/extension';

import { audience, notShared, taken } from '../../contract/ports.ts';
import type { Entry, Share } from '../domain/ports.ts';
import type { Alone } from './alone.ts';
import { plainOf, portOf, serverOf, wanted } from './asked.ts';
import type { Asking, Wanted } from './asked.ts';
import type { Found } from './runner.ts';
import { servingOf, through } from './serving.ts';
import { closedMark } from './shown.ts';
import { kept, tableOf } from './table.ts';
import { still } from './tailscale.ts';

export type Plan = {
    readonly seen?: string;
    readonly steps: readonly string[];
    readonly writes: readonly string[];
};

// value: a share a network serves, and the machine whose network it is.
type Standing = { readonly at: Machine; readonly entry: Entry; readonly found: Found };

// value: what a share foretold asks of the network of its server, and the link of its port that stands before it.
type Placing = {
    readonly asked: Wanted;
    readonly before: Standing | undefined;
    readonly server: Machine;
};

function reachers(to: string, at: Machine): string {
    return to === audience.public
        ? 'anyone on the internet'
        : `every machine of the private network of ${at.name()}`;
}

function linkOf(one: Share): string {
    return one.link === '' ? 'its link' : one.link;
}

function schemeOf(plain: boolean): string {
    return plain ? 'plain http' : 'https';
}

function tableAt(machine: Machine): string {
    return `ports.${kept}/${machine.name()}`;
}

// value: what a change of an entry writes: the entry of the network that serves it, and, when a Mac serves it for its
// guest, the table of that Mac, which carries it.
function touched(machine: Machine, at: Machine, entry: Entry): readonly string[] {
    const verb = entry.funnel ? 'funnel' : 'serve';
    const network = `tailscale.${verb}/${at.name()}/${String(entry.served)}`;
    return at === machine ? [network] : [tableAt(at), network];
}

// invariant: what a link taken away writes: the entry of the network only while it is Spwn's, for one that is gone or
// that something else holds is never touched, and the table of the Mac that carried it.
function closed(machine: Machine, { at, entry, found }: Standing): readonly string[] {
    if (found === 'served') {
        return touched(machine, at, entry);
    }
    return at === machine ? [] : [tableAt(at)];
}

function written(machine: Machine, ...entries: readonly (readonly string[])[]): readonly string[] {
    return [...new Set([tableAt(machine), ...entries.flat()])];
}

function opening(machine: Machine, at: Machine, entry: Entry): string {
    const name = machine.name();
    const to = reachers(entry.funnel ? audience.public : audience.private, at);
    const by = `by a link over ${schemeOf(entry.plain === true)} on port ${String(entry.served)} of ${at.name()}`;
    const lacking = at === machine ? '' : `, as ${name} has no Tailscale signed in`;
    return `Open port ${String(entry.port)} of ${name} to ${to}, ${by}${lacking}`;
}

function closing(machine: Machine, one: Share, standing: Standing): string {
    if (standing.found === 'served') {
        return `Close ${linkOf(one)}, by which ${reachers(one.to, standing.at)} reached port ${String(one.port)} of ${machine.name()}`;
    }
    return standing.found === 'other'
        ? `Forget ${linkOf(one)}, whose place another program now holds on ${standing.at.name()}`
        : `Forget ${linkOf(one)}, which ${standing.at.name()} no longer serves`;
}

type PortInput = { readonly port: string };
type ShareInput = PortInput & { readonly to: string };
type StateInput = { readonly state: string };

// value: what each change of the ports would do, read as the change reads it; a plan waits its turn as a change does,
// so it is read of a table no change is half way through.
export class Plans {
    readonly #asking: Asking;
    readonly #queue: Alone;

    constructor(asking: Asking, queue: Alone) {
        this.#asking = asking;
        this.#queue = queue;
    }

    async share(context: Context, machine: Machine, input: ShareInput): Promise<Plan> {
        return await this.#queue.run(async () => await this.#shared(context, machine, input));
    }

    async unshare(context: Context, machine: Machine, input: PortInput): Promise<Plan> {
        return await this.#queue.run(async () => await this.#unshared(context, machine, input));
    }

    async https(context: Context, machine: Machine, input: StateInput): Promise<Plan> {
        return await this.#queue.run(async () => await this.#switched(context, machine, input));
    }

    // invariant: a share foretold says who would reach the port, and on which port of which machine, before anything
    // opens; it is refused where the share would be, and asks Tailscale only what it is and what it serves.
    async #shared(context: Context, machine: Machine, input: ShareInput): Promise<Plan> {
        const name = machine.name();
        const asked = wanted(name, input);
        const { shared, to } = asked;
        const table = await tableOf(context, machine);
        const current = table.share(shared);
        if (current?.to === to) {
            const said = `Leave port ${String(shared)} of ${name} shared as it is, at ${linkOf(current)}`;
            return { steps: [said], writes: [] };
        }
        const server = await serverOf(this.#asking, context, machine, asked);
        const before =
            current === undefined ? undefined : await this.#standing(context, machine, current);
        const steps =
            current === undefined || before === undefined
                ? []
                : [closing(machine, current, before)];
        const freed = before === undefined ? [] : closed(machine, before);
        if (to === audience.local) {
            const said = `Keep port ${String(shared)} to ${name} alone: Spwn opens no link to it`;
            return { steps: [...steps, said], writes: written(machine, freed) };
        }
        const entry = await this.#entry(context, machine, { asked, before, server });
        return {
            steps: [...steps, opening(machine, server, entry)],
            writes: written(machine, freed, touched(machine, server, entry)),
        };
    }

    async #unshared(context: Context, machine: Machine, input: PortInput): Promise<Plan> {
        const name = machine.name();
        const shared = portOf(input.port);
        const table = await tableOf(context, machine);
        const current = table.share(shared);
        if (current === undefined) {
            throw notShared.of(`${name}: ${String(shared)}`);
        }
        const seen = closedMark(machine, current);
        const standing = await this.#standing(context, machine, current);
        if (standing === undefined) {
            const said = `Forget port ${String(shared)} of ${name}, which Spwn opened to nobody else`;
            return { seen, steps: [said], writes: written(machine) };
        }
        return {
            seen,
            steps: [closing(machine, current, standing)],
            writes: written(machine, closed(machine, standing)),
        };
    }

    // invariant: a switch foretold names each link that stops working and the one that takes its place, and no public
    // link, which stays https.
    async #switched(context: Context, machine: Machine, input: StateInput): Promise<Plan> {
        const name = machine.name();
        const plain = plainOf(input.state);
        const table = await tableOf(context, machine);
        const steps: string[] = [];
        const writes: (readonly string[])[] = [];
        for (const one of table.moving(plain)) {
            const standing = await this.#standing(context, machine, one);
            if (standing !== undefined) {
                const { at, entry, found } = standing;
                if (found === 'other') {
                    throw taken.of(`${name}: ${String(one.port)}`);
                }
                const aimed = await this.#asking.networks.aimedAgain(context, machine, entry);
                steps.push(
                    closing(machine, one, standing),
                    opening(machine, at, { ...aimed, plain }),
                );
                writes.push(touched(machine, at, entry));
            }
        }
        if (table.plain === plain && steps.length === 0) {
            const said = `Leave the private links of ${name} over ${schemeOf(plain)}, as they are`;
            return { steps: [said], writes: [] };
        }
        const said = `Serve the private links of ${name} over ${schemeOf(plain)}, those made later too`;
        return { steps: [said, ...steps], writes: written(machine, ...writes) };
    }

    // invariant: a link that stands is read of the network that serves it: one that cannot be read would not be taken
    // back, so the change foretold is refused as the change would be.
    async #standing(context: Context, machine: Machine, one: Share): Promise<Standing | undefined> {
        const { entry } = one;
        if (entry === undefined) {
            return undefined;
        }
        const { runner } = this.#asking;
        const at = await servingOf(context, machine, entry);
        const found = at === undefined ? 'unread' : await runner.found(context, at, entry);
        if (at === undefined || found === 'unread') {
            throw still(machine.name(), one, through(entry));
        }
        return { at, entry, found };
    }

    async #entry(
        context: Context,
        machine: Machine,
        { asked, before, server }: Placing,
    ): Promise<Entry> {
        const table = await tableOf(context, machine);
        const leaving = before?.at === server ? before.entry : undefined;
        return await this.#asking.networks.chosen(context, machine, server, {
            ...asked,
            leaving,
            table: table.without(asked.shared),
        });
    }
}
