import type { Place } from '../../__setup__/homes.ts';
import { call } from '../../__setup__/life.ts';

export type State = 'absent' | 'running' | 'stopped';

// value: what a machine is known to be, by its name.
export type Fleet = Readonly<Record<string, State>>;

// value: what one call does to a machine in each state it can be in: the state it leaves, or the code it is refused with,
// which leaves the machine as it was; `kept` says the journal holds a line of it.
export interface Act {
    readonly call: string;
    readonly from: Readonly<Record<State, { readonly code: string } | { readonly to: State }>>;
    readonly kept: boolean;
    readonly line: (name: string) => string;
}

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
        kept: true,
        line: (name) => line('machines.create', { image: 'base', name }),
    },
    {
        call: 'machines.start',
        from: {
            absent: none,
            running: { code: 'machine.already-running' },
            stopped: { to: 'running' },
        },
        kept: false,
        line: (name) => line('machines.start', { name }),
    },
    {
        call: 'machines.stop',
        from: { absent: none, running: { to: 'stopped' }, stopped: { to: 'stopped' } },
        kept: true,
        line: (name) => line('machines.stop', { machine: name }, yes),
    },
    {
        call: 'machines.restart',
        from: { absent: none, running: { to: 'running' }, stopped: { to: 'running' } },
        kept: true,
        line: (name) => line('machines.restart', { machine: name }, yes),
    },
    {
        call: 'machines.keep',
        from: { absent: none, running: { to: 'running' }, stopped: { to: 'stopped' } },
        kept: false,
        line: (name) => line('machines.keep', { machine: name }),
    },
    {
        call: 'machines.delete',
        from: {
            absent: none,
            running: { code: 'machine.running' },
            stopped: { to: 'absent' },
        },
        kept: true,
        line: (name) => line('machines.delete', { name }, { ...yes, typed: name }),
    },
    {
        call: 'machines.stop',
        from: unanswered('confirmation.needed'),
        kept: false,
        line: (name) => line('machines.stop', { machine: name }),
    },
    {
        call: 'machines.delete',
        from: { ...unanswered('confirmation.mismatch'), absent: none },
        kept: true,
        line: (name) => line('machines.delete', { name }, { ...yes, typed: 'another' }),
    },
];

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

// value: the code an act ends with from a state, `answer` when it is done, and the state it leaves.
export function endOf(act: Act, state: State): { readonly ends: string; readonly to: State } {
    const end = act.from[state];
    return 'code' in end ? { ends: end.code, to: state } : { ends: 'answer', to: end.to };
}

// value: the line the journal keeps of an act that ended so; none for an act it keeps no line of.
export function journaled(act: Act, ends: string): readonly string[] {
    return act.kept ? [`${act.call} ${ends === 'answer' ? 'done' : `refused ${ends}`}`] : [];
}

// value: how a call ended: `answer`, or the code of its failure.
export function ended(answered: string): string {
    return answered.startsWith('{"answer":')
        ? 'answer'
        : (/^\{"failure":\{"code":"(?<code>[^"]+)"/u.exec(answered)?.groups?.code ?? answered);
}

// value: the machines Spwn made, each with its state, as the engine lists them after a call; this Mac is left out.
export async function listed(place: Place): Promise<readonly string[]> {
    const every = await rows(place, 'machines.list', 'machines', ['name', 'state']);
    return every.filter((row) => !row.startsWith('This Mac')).toSorted();
}
