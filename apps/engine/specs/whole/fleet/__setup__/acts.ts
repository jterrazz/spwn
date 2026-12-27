import { realKernel } from '@spwn/core/engine/system';

import { declared } from '../../../../declared.ts';
import { lined } from '../../../../lined.ts';
import type { Place } from '../../__setup__/homes.ts';
import { call } from '../../__setup__/life.ts';

export type State = 'absent' | 'running' | 'stopped';

// value: what a machine is known to be, by its name.
export type Fleet = Readonly<Record<string, State>>;

// value: what one call does to a machine in each state it can be in: the state it leaves, or the code it is refused with,
// which leaves the machine as it was.
export interface Act {
    readonly call: string;
    readonly from: Readonly<Record<State, { readonly code: string } | { readonly to: State }>>;
    readonly line: (name: string) => string;
    // value: said of an act whose answer names its machine and no state.
    readonly stateless?: boolean;
}

// value: how an install ends on a machine at rest: a failure, where every other code here is a refusal.
const unreachable = 'extension.machine-unreachable';

const none = { code: 'machine.no-machine' };

function line(name: string, input: Readonly<Record<string, string>>, word = {}): string {
    return JSON.stringify({ call: name, input, ...word });
}

const yes = { confirmed: true };

function unanswered(code: string): Act['from'] {
    return { absent: { code }, running: { code }, stopped: { code } };
}

export const acts: readonly Act[] = [
    {
        call: 'machines.create',
        from: {
            absent: { to: 'stopped' },
            running: { code: 'machine.taken' },
            stopped: { code: 'machine.taken' },
        },
        line: (name) => line('machines.create', { image: 'base', name }),
    },
    {
        call: 'machines.start',
        from: {
            absent: none,
            running: { code: 'machine.already-running' },
            stopped: { to: 'running' },
        },
        line: (name) => line('machines.start', { name }),
    },
    {
        call: 'machines.stop',
        from: { absent: none, running: { to: 'stopped' }, stopped: { to: 'stopped' } },
        line: (name) => line('machines.stop', { machine: name }, yes),
    },
    {
        call: 'machines.restart',
        from: { absent: none, running: { to: 'running' }, stopped: { to: 'running' } },
        line: (name) => line('machines.restart', { machine: name }, yes),
    },
    {
        call: 'machines.keep',
        from: { absent: none, running: { to: 'running' }, stopped: { to: 'stopped' } },
        line: (name) => line('machines.keep', { machine: name }),
    },
    {
        call: 'machines.delete',
        from: {
            absent: none,
            running: { code: 'machine.running' },
            stopped: { to: 'absent' },
        },
        line: (name) => line('machines.delete', { name }, { ...yes, typed: name }),
    },
    {
        call: 'machines.stop',
        from: unanswered('confirmation.needed'),
        line: (name) => line('machines.stop', { machine: name }),
    },
    {
        call: 'machines.delete',
        from: { ...unanswered('confirmation.mismatch'), absent: none },
        line: (name) => line('machines.delete', { name }, { ...yes, typed: 'another' }),
    },
];

// value: a plugin of a tool apt installs, its file by its path.
export function tool(name: string): readonly [string, string] {
    return [
        `plugins/${name}.yaml`,
        `kind: plugin\nsummary: 'A tool apt installs.'\napp:\n    install:\n        apt: ${name}\n`,
    ];
}

const power = new Set(['machines.restart', 'machines.start', 'machines.stop']);

// value: the acts drawn on a machine whose guest is at work: installs of one tool, whose steps run in the guest while
// other calls have the engine's turn, and what starts and stops that guest.
export function working(name: string): readonly Act[] {
    const plugin = `@fleet/${name}`;
    const install: Act = {
        call: 'plugins.install',
        from: {
            absent: { code: 'extension.no-machine' },
            running: { to: 'running' },
            stopped: { code: unreachable },
        },
        line: (machine) => line('plugins.install', { machine, plugin }, { ...yes, typed: plugin }),
        stateless: true,
    };
    const powering = acts.filter((act) => power.has(act.call) && 'to' in act.from.stopped);
    return [install, install, ...powering];
}

// value: the machines a fleet lists, each with its state, in the order of their names.
export function listing(fleet: Fleet): readonly string[] {
    return Object.entries(fleet)
        .filter(([, state]) => state !== 'absent')
        .map(([name, state]) => `${name} ${state}`)
        .toSorted();
}

function at(value: unknown, name: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;
}

// value: the objects a call answered under the name given, each field asked of them written, one line for each.
export async function rows(
    place: Place,
    asked: string,
    under: string,
    fields: readonly string[],
): Promise<readonly string[]> {
    const read: unknown = JSON.parse(await call(place, `{"call":"${asked}","input":{}}`));
    const held = at(at(read, 'answer'), under);
    return (Array.isArray(held) ? held : []).map((row: unknown) =>
        fields
            .map((field) => at(row, field))
            .filter((word) => typeof word === 'string')
            .join(' '),
    );
}

// value: how an act ends from a state, by its code or by its answer, which names the machine and the state it leaves.
export function endOf(
    act: Act,
    name: string,
    state: State,
): { readonly ends: string; readonly to: State } {
    const end = act.from[state];
    if ('code' in end) {
        return { ends: end.code, to: state };
    }
    const said = act.stateless === true || end.to === 'absent' ? '' : ` ${end.to}`;
    return { ends: `answer ${name}${said}`, to: end.to };
}

export function done(ends: string): boolean {
    return ends.startsWith('answer ');
}

// value: the calls the engine keeps a line of, by its own rule over what it declares, so no table here says it again.
const keeps: ReadonlySet<string> = new Set(
    declared(
        realKernel(() => {
            throw new Error('a declaration of the program ends nothing');
        }),
    )
        .map((handler) => handler.meta())
        .filter((meta) => lined(meta))
        .map(({ name }) => name),
);

// value: the line the journal keeps of an act that ended so; none for a call it keeps no line of, nor for an ask that
// still waits for its yes.
export function journaled(act: Act, ends: string): readonly string[] {
    const outcome = ends === unreachable ? 'failed' : 'refused';
    return keeps.has(act.call) && ends !== 'confirmation.needed'
        ? [`${act.call} ${done(ends) ? 'done' : `${outcome} ${ends}`}`]
        : [];
}

// value: how a call ended: the machine its answer names, and its state when it says one, or the code of its failure.
export function ended(answered: string): string {
    const read: unknown = answered.startsWith('{') ? JSON.parse(answered) : {};
    const { answer, code } = { answer: at(read, 'answer'), code: at(at(read, 'failure'), 'code') };
    if (answer === undefined) {
        return typeof code === 'string' ? code : answered;
    }
    const state = at(answer, 'state');
    const said = typeof state === 'string' ? ` ${state}` : '';
    return `answer ${String(at(answer, 'name') ?? at(answer, 'machine'))}${said}`;
}

// value: the machines Spwn made, each with its state, as the engine lists them after a call; this Mac is left out.
export async function listed(place: Place): Promise<readonly string[]> {
    const every = await rows(place, 'machines.list', 'machines', ['name', 'state']);
    return every.filter((row) => !row.startsWith('This Mac')).toSorted();
}
