import { thisMac } from '../../../../extension/machine.ts';
import { ask, bindPlan } from '../../../../kernel/call/call.ts';
import type { Handler, Router } from '../../../../kernel/call/call.ts';
import { reading } from '../../../../kernel/call/meta.ts';
import type { Plan } from '../../../../kernel/call/meta.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { list } from '../../../device/contract/device.ts';
import { badScope, off, on, unset } from '../../contract/switches.ts';
import type { Switched, Turned, Unset, Widely } from '../../contract/switches.ts';
import { leaving } from './active.ts';
import { namedOf } from './named.ts';
import { reachedOf } from './opened.ts';
import type { Settled } from './opened.ts';
import { Widening } from './wide.ts';
import type { Around, Wide } from './wide.ts';

type Turns = Around & {
    readonly locate: (context: Context, machine: string) => Promise<string>;
};

// value: the Macs linked to this one, by the names it gave them, as the devices say them.
function linkedOf(peers: Router): Around['linked'] {
    return async (context) => {
        const { linked } = await ask(reading(context), peers, list, {});
        return (linked ?? []).map((one) => one.name);
    };
}

// invariant: a choice has one reach: every machine alone, this Mac with its machines, or the one machine named. A
// reach that contradicts another is refused before anything is read.
async function scopeOf(
    given: Turns,
    context: Context,
    input: Turned,
): Promise<undefined | Wide['level']> {
    const all = input.all === 'true';
    const mac = input['with-machines'] === 'true';
    if (!all && !mac) {
        return undefined;
    }
    const elsewhere =
        input.machine !== '' && (all || (await given.locate(context, input.machine)) !== thisMac);
    if ((all && mac) || elsewhere) {
        throw badScope.of(input.extension);
    }
    return all ? 'all' : 'mac';
}

// value: a turn of one machine, or the choice of several where the ask names a wider reach; `said` is what a choice of
// several answers beside its machines.
function either<Answer>(
    given: Turns,
    wanted: boolean | undefined,
    run: {
        readonly one: (context: Context, input: Turned) => Promise<Answer>;
        readonly plan: (context: Context, input: Turned) => Promise<Plan>;
        readonly said: (extension: string, widely: Widely) => Answer;
    },
): readonly [
    act: (context: Context, input: Turned) => Promise<Answer>,
    plan: (context: Context, input: Turned) => Promise<Plan>,
] {
    const widening = new Widening(given);
    return [
        async (context, input) => {
            const level = await scopeOf(given, context, input);
            const { extension: name } = input;
            return level === undefined
                ? await run.one(context, input)
                : run.said(name, await widening.choose(context, { level, name, on: wanted }));
        },
        async (context, input) => {
            const level = await scopeOf(given, context, input);
            const { extension: name } = input;
            return level === undefined
                ? await run.plan(context, input)
                : await widening.foretold(context, { level, name, on: wanted });
        },
    ];
}

// value: the calls that turn an extension on or off, and that remove the choice made, for one machine or for several;
// whatever leaves it off lets go of what it keeps alive.
function turnsOf(given: Turns): readonly Handler[] {
    const { gate, opened, parts, switches } = given;
    const unsetting = leaving(
        async (context, input) => await switches.unset(context, input),
        parts,
        opened,
        gate,
    );
    const turnOn = either<Switched>(given, true, {
        one: switches.turn(true),
        plan: switches.foretold(true),
        said: (extension, widely) => ({ extension, on: true, widely }),
    });
    const turnOff = either<Switched>(given, false, {
        one: leaving(switches.turn(false), parts, opened, gate),
        plan: switches.foretold(false),
        said: (extension, widely) => ({ extension, on: false, widely }),
    });
    const remove = either<Unset>(given, undefined, {
        one: unsetting,
        plan: async (context, input) => await switches.unsetWould(context, input),
        said: (extension, widely) => ({ extension, widely }),
    });
    return [bindPlan(on, ...turnOn), bindPlan(off, ...turnOff), bindPlan(unset, ...remove)];
}

// value: the calls that turn the extensions, over the machines of the fleet and the Macs linked to this one.
export function turningOf(
    peers: Router,
    settled: Settled,
    held: Pick<Turns, 'gate' | 'opened' | 'parts' | 'switches'>,
): readonly Handler[] {
    return turnsOf({
        ...held,
        linked: linkedOf(peers),
        locate: reachedOf(() => settled.fleet).locate,
        machines: namedOf(() => settled.fleet).listed,
    });
}
