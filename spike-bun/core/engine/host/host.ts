import { ThisMac } from '../../extension/extension.js';
import type { Call, Extension, Machine, Released } from '../../extension/extension.js';
import { BadInput, bind, held, keys } from '../../kernel/call.js';
import type { Handler, Meta } from '../../kernel/call.js';
import { Mismatch, named } from '../../kernel/confirmation.js';
import type { Asked } from '../../kernel/confirmation.js';
import { because, of } from '../../kernel/failure.js';
import type { Mode } from '../../kernel/failure.js';

export const NoMachine: Mode = {
    code: 'extension.no-machine',
    repair: 'run `machines list` to read the names',
    type: 'not-found',
    when: 'this host has no machine of that name',
};

export const Unreachable: Mode = {
    code: 'extension.machine-unreachable',
    repair: 'check that `machines list` shows it running, then run it again',
    type: 'failed',
    when: 'the machine could not be reached, so nothing was asked of it',
};

export const ReleasedHolds: Mode = {
    code: 'extension.released',
    repair: 'do it from the released Spwn; --plan still says what it would do',
    type: 'refused',
    when: 'the machine is still run by the released Spwn, so nothing acts on it before the swap',
};

// value: how the core opens the machine a call names, before the extension hears of it.
export type Open = (asked: Asked, machine: string) => Promise<Machine>;

const machine = 'machine';

function holds(released: Released): boolean {
    return released.tailnet || released.labels.length > 0;
}

function acts(of_: Extension, meta: Meta): boolean {
    return (
        meta.confirms ||
        meta.plans ||
        meta.acts ||
        of_.commands.some(
            (one) => one.call === meta.name && (one.plans === true || one.names === true),
        )
    );
}

// invariant: a call of an extension reads the machine `--on` names first, This Mac when none is named, and a machine
// named twice is refused. A name typed again for a call on This Mac gives the word only when it is This Mac's name.
// The one refusal of an act on a machine the released Spwn holds is made here, before the handler runs, and never to
// a plan, which changes nothing.
function onMachine(of_: Extension, call: Call, open: Open): Handler {
    const inner = (opened: Machine | undefined): Handler =>
        bind(call.declared, async (asked, input) => {
            if (opened === undefined) {
                throw of(NoMachine, ThisMac);
            }
            return await call.run(asked, opened, input);
        });
    const own = inner(undefined).meta;
    const meta: Meta = {
        ...own,
        errors: [...own.errors, NoMachine, Unreachable, ReleasedHolds],
        far: own.far || of_.commands.some((one) => one.call === own.name && one.far === true),
        inputs: [
            {
                help: 'the machine it acts on; This Mac, or the one spwn use chose, when it is left out',
                name: machine,
                on: true,
            },
            ...own.inputs,
        ],
    };
    return {
        invoke: async (asked: Asked, raw: string): Promise<unknown> => {
            const pairs = raw === '' ? [] : keys(raw);
            if (pairs === undefined) {
                throw because(BadInput, own.name, new Error('json: the input is no document'));
            }
            const given = held(raw, machine);
            if (given.length > 1) {
                throw of(BadInput, `${own.name}: the machine is named twice`);
            }
            let on = ThisMac;
            if (given[0] !== undefined && given[0] !== 'null') {
                const parsed: unknown = JSON.parse(given[0]);
                if (typeof parsed !== 'string') {
                    throw because(BadInput, own.name, new Error('json: the machine is no text'));
                }
                on = parsed;
            }
            const rest = pairs.filter((pair) => pair.key.toLowerCase() !== machine);
            let worded = asked;
            if (asked.typed !== undefined && asked.typed !== '' && on === ThisMac) {
                if (asked.typed !== ThisMac) {
                    throw of(Mismatch, asked.typed);
                }
                worded = named(asked, asked.typed);
            }
            const opened = await open(worded, on);
            if (acts(of_, own) && !worded.planning && holds(opened.released())) {
                throw of(ReleasedHolds, own.name);
            }
            return await inner(opened).invoke(
                worded,
                `{${rest.map((pair) => `${JSON.stringify(pair.key)}:${pair.raw}`).join(',')}}`,
            );
        },
        meta,
    };
}

export function calls(of_: Extension, open: Open): Handler[] {
    return of_.calls.map((call) => onMachine(of_, call, open));
}
