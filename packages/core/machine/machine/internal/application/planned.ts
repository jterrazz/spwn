import { bindPlan } from '../../../../kernel/call/call.ts';
import type { Handler, Sight } from '../../../../kernel/call/call.ts';
import { foreseen } from '../../../../kernel/call/foreseen.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { asksPerson, marked, tells, untold } from '../../../../kernel/confirmation/known.ts';
import type { CleanupInput } from '../../contract/inputs.ts';
import { cleanup, create, edit, remove, restart, start, stop } from '../../contract/machines.ts';
import { thisMacName } from '../../contract/modes.ts';
import { folded } from '../domain/name.ts';
import type { Machinefiles } from './gateway/host.ts';
import { instance, resolved } from './instance.ts';
import { meant } from './known.ts';
import type { Machines } from './machines.ts';
import {
    cleaning,
    creation,
    deletion,
    editing as edition,
    judged,
    restarting,
    starting,
    stopping,
} from './plans.ts';

// value: what a make or a rename reads beside the machines.
export type Making = {
    // value: the reader and the follow of a Machinefile a create `--from` is an instance of.
    readonly machinefiles?: Machinefiles | undefined;
    // value: the name This Mac's first run gave it, and whether it gave one; none where no first run names This Mac.
    readonly thisMac?: (context: Context) => Promise<readonly [name: string, found: boolean]>;
};

// invariant: the name This Mac's first run gave it names This Mac in `--machine`, so no machine is made or renamed
// under it, its case aside: a machine of that name would take This Mac's calls while it stands, then hand them back
// unasked once deleted. It is read only by a make or a rename that names one.
async function notThisMac(
    context: Context,
    thisMac: Making['thisMac'],
    typed: string,
): Promise<void> {
    if (thisMac === undefined || typed === '') {
        return;
    }
    const [given, found] = await thisMac(context);
    if (found && folded(given) === folded(typed)) {
        throw thisMacName.of(typed);
    }
}

function making(machines: Machines, given: Making): Handler {
    return bindPlan(
        create,
        async (context, input) => {
            await notThisMac(context, given.thisMac, input.name);
            return await instance(machines, given.machinefiles, context, input);
        },
        async (context, input) => {
            await notThisMac(context, given.thisMac, input.name);
            const { ordered } = await resolved(given.machinefiles, context, input);
            return await creation(machines, context, ordered);
        },
    );
}

function booting(machines: Machines): Handler {
    return bindPlan(
        start,
        async (context, input) => await machines.start(context, input),
        async (context, input) => await starting(machines, context, input),
    );
}

function editing(machines: Machines, thisMac: Making['thisMac']): Handler {
    return bindPlan(
        edit,
        async (context, input) => {
            await notThisMac(context, thisMac, input.name);
            return await machines.edit(context, input);
        },
        async (context, input) => {
            await notThisMac(context, thisMac, input.name);
            return await edition(machines, context, input);
        },
    );
}

// invariant: a person is asked of a cleanup by the machines it would delete, each by its creation: another made under
// one of their names since is another question, and one whose creation nothing says refuses the whole of it.
async function cleaned(machines: Machines, context: Context, input: CleanupInput): Promise<Sight> {
    return await foreseen(context, async (on) => {
        const [fleet, chosen] = await machines.cleaning(on, input);
        const seen: string[] = [];
        for (const one of fleet.filter(({ id }) => chosen.deleted.includes(id))) {
            const born = (await machines.host.creation?.(on, one.id)) ?? '';
            if (!tells(born)) {
                throw untold.of(one.name);
            }
            seen.push(marked([born, one.name]));
        }
        return { ...(await cleaning(machines, on, input)), seen: marked(seen) };
    });
}

// value: the calls that end what runs on a machine, or the machine, each with what it would do.
function ending(
    machines: Machines,
): Readonly<Record<'cleanup' | 'remove' | 'restart' | 'stop', Handler>> {
    return {
        cleanup: bindPlan(
            cleanup,
            async (context, input) => await machines.cleanup(context, input),
            async (context, input) => await cleaning(machines, context, input),
            async (context, input) => await cleaned(machines, context, input),
        ),
        remove: bindPlan(
            remove,
            async (context, input) => {
                await meant(machines, context, input);
                return await machines.delete(context, input);
            },
            async (context, input) => await deletion(machines, context, input),
            async (context, input) => {
                if (asksPerson(context)) {
                    await judged(machines, context, input);
                }
                return '';
            },
        ),
        restart: bindPlan(
            restart,
            async (context, input) => await machines.restart(context, input),
            async (context, input) => await restarting(machines, context, input),
        ),
        stop: bindPlan(
            stop,
            async (context, input) => await machines.halt(context, input),
            async (context, input) => await stopping(machines, context, input),
        ),
    };
}

// value: the calls that change a machine Spwn makes, each bound with what it would do.
export function changing(
    machines: Machines,
    given: Making,
): Readonly<
    Record<'cleanup' | 'create' | 'edit' | 'remove' | 'restart' | 'start' | 'stop', Handler>
> {
    return {
        ...ending(machines),
        create: making(machines, given),
        edit: editing(machines, given.thisMac),
        start: booting(machines),
    };
}
