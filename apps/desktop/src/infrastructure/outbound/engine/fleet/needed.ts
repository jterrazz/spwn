import { verbOf } from '../../../../application/fleet/commands.ts';
import type { Call, Need } from '../../../../application/fleet/model.ts';
import { UNSERVED } from '../../../../application/fleet/read.ts';
import { everyOf, isObject, textOf } from './asked.ts';

// invariant: a need's tone is `bad` for what stops a part of the work now and `warn` for the rest, and never another
// word (packages/core/engine/findings/contract/findings.ts, `Need`); both need the owner.
const TONES = new Set(['bad', 'warn']);

function argumentsOf(value: unknown): Readonly<Record<string, string>> | undefined {
    if (!isObject(value)) {
        return undefined;
    }
    const entries = Object.entries(value);
    return entries.every(([, one]) => typeof one === 'string')
        ? Object.fromEntries(
              entries.filter((one): one is [string, string] => typeof one[1] === 'string'),
          )
        : undefined;
}

// value: the inputs the window's words read for an act a need carries, from the machine the need is about and the
// value: arguments of its fix; an act this table does not name keeps the engine's arguments.
const WINDOWED: Readonly<
    Record<string, (machine: string, held: Readonly<Record<string, string>>) => Call['inputs']>
> = {
    'accounts.sign-in': (machine, held) => ({ account: held.service ?? '', on: machine }),
    'machinefile.apply': (machine) => ({ machines: [machine] }),
    'machines.restart': (machine) => ({ name: machine }),
    'machines.start': (machine) => ({ name: machine }),
    'storage.free': (machine) => ({ device: machine }),
};

// invariant: a need this Mac read is met by its own id: the act it carries is said in the window's words, and asked
// as `needs.fix` of that id, so the engine runs the call the need holds and never one the window wrote. A need read on
// another Mac is a place, never an act, whatever it carries.
function resolutionOf(
    fix: unknown,
    need: { readonly id: string; readonly machine: string; readonly repair: string },
): Need['resolution'] | undefined {
    if (fix === undefined) {
        return { kind: 'place', where: need.repair };
    }
    const name = textOf(fix, 'call');
    const held = isObject(fix) ? argumentsOf(fix.arguments) : undefined;
    if (name === undefined || held === undefined) {
        return undefined;
    }
    const inputs = Object.hasOwn(WINDOWED, name)
        ? (WINDOWED[name]?.(need.machine, held) ?? held)
        : held;
    const call: Call = { inputs: { ...inputs, need: need.id }, name };
    return { call, kind: 'act', verb: verbOf(call) ?? UNSERVED };
}

const foundOverloaded = (need: Readonly<Record<string, unknown>>) =>
    need.check === 'overloaded' && need.unread !== true ? { overloaded: true as const } : {};

// value: the name the engine gives this Mac as the reporter of what it read itself.
const THIS_MAC = 'This Mac';

// invariant: a machine is addressed by the Mac that read it and its name: one of another Mac is never one of this Mac's,
// invariant: though both have one name. A need about the reporter itself names no machine.
const aboutOf = (from: string, machine: string): Pick<Need, 'from' | 'machine'> => {
    const named = machine === '' ? {} : { machine };
    return from === THIS_MAC ? named : { from: { mac: from, ...(machine === from ? {} : named) } };
};

// value: the words every need has, or none when one is missing or its tone is no tone.
function wordsOf(value: unknown) {
    const [id, from, machine, says, repair, tone] = [
        'id',
        'from',
        'machine',
        'says',
        'repair',
        'tone',
    ].map((key) => textOf(value, key));
    const known =
        id !== undefined &&
        from !== undefined &&
        machine !== undefined &&
        says !== undefined &&
        repair !== undefined;
    return known && TONES.has(tone ?? '') ? { from, id, machine, repair, says } : undefined;
}

// value: one need of needs.list, or none when it cannot be read; a cleared one is read as cleared.
function needOf(value: unknown): 'cleared' | Need | undefined {
    const words = wordsOf(value);
    if (!isObject(value) || words === undefined) {
        return undefined;
    }
    if (value.cleared === true) {
        return 'cleared';
    }
    const { from, id, machine, repair, says } = words;
    const resolution = resolutionOf(from === THIS_MAC ? value.fix : undefined, {
        id,
        machine,
        repair,
    });
    if (resolution === undefined) {
        return undefined;
    }
    return {
        id,
        ...aboutOf(from, machine),
        ...foundOverloaded(value),
        resolution,
        sentence: repair,
        text: says,
        ...(value.unread === true ? { unread: true as const } : {}),
    };
}

export function needsOf(answer: unknown): readonly Need[] | undefined {
    const listed = everyOf(isObject(answer) ? answer.needs : undefined, needOf);
    return listed?.filter((one): one is Need => one !== 'cleared');
}
