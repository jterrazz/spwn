import { drawer } from '../../../__tests__/__setup__/shapes.ts';
import type { Draw } from '../../../__tests__/__setup__/shapes.ts';
import { unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { openedOver } from './__setup__/fleet.ts';

type State = 'absent' | 'running' | 'stopped';

// value: what a machine is known to be, by its name.
type Fleet = Readonly<Record<string, State>>;

// value: what one call does to a machine in each state it can be in: the state it leaves, or the code it is refused with,
// which leaves the machine as it was; `kept` says the journal holds a line of it.
interface Act {
    readonly call: string;
    readonly from: Readonly<Record<State, { readonly code: string } | { readonly to: State }>>;
    readonly kept: boolean;
    readonly line: (name: string) => string;
}

// value: one call drawn: its line, how it must end, the fleet after it, and its line of the journal if it has one.
interface Step {
    readonly after: Fleet;
    readonly ends: string;
    readonly journaled?: string;
    readonly line: string;
}

const none = { code: 'machine.no-machine' };

function line(name: string, input: Readonly<Record<string, string>>, word = {}): string {
    return JSON.stringify({ call: name, input, ...word });
}

const yes = { confirmed: true };

function unanswered(code: string): Act['from'] {
    return { absent: { code }, running: { code }, stopped: { code } };
}

const acts: readonly Act[] = [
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

// value: as many calls as asked, each drawn on a machine of the fleet, with what each must answer and leave.
function ordered(draw: Draw, names: readonly string[], count: number): readonly Step[] {
    let fleet: Fleet = Object.fromEntries(names.map((name) => [name, 'absent']));
    return Array.from({ length: count }, () => {
        const act = acts[draw(acts.length)];
        const name = names[draw(names.length)] ?? '';
        const end = act?.from[fleet[name] ?? 'absent'];
        if (act === undefined || end === undefined) {
            throw new Error('the draw fell outside the acts');
        }
        const code = 'code' in end ? end.code : 'answer';
        fleet = 'to' in end ? { ...fleet, [name]: end.to } : fleet;
        return {
            after: fleet,
            ends: code,
            ...(act.kept
                ? { journaled: `${act.call} ${'to' in end ? 'done' : `refused ${end.code}`}` }
                : {}),
            line: act.line(name),
        };
    });
}

// value: the machines a fleet lists, each with its state, in the order of their names.
function listing(fleet: Fleet): readonly string[] {
    return Object.entries(fleet)
        .filter(([, state]) => state !== 'absent')
        .map(([name, state]) => `${name} ${state}`)
        .toSorted();
}

const names = ['one', 'two'];

function at(value: unknown, name: string): unknown {
    return typeof value === 'object' && value !== null ? Reflect.get(value, name) : undefined;
}

// value: the objects a call answered under the name given, each field asked of them written, one line for each.
async function rows(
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

// value: how a call ended: `answer`, or the code of its failure.
function ended(answered: string): string {
    return answered.startsWith('{"answer":')
        ? 'answer'
        : (/^\{"failure":\{"code":"(?<code>[^"]+)"/u.exec(answered)?.groups?.code ?? answered);
}

describe('order', () => {
    afterAll(async () => {
        await unmade();
    });

    // invariant: a seed is its whole order, on any computer: a red names its seed and the calls that led to it.
    test.each([1, 2026, 48_271])(
        'the calls of a machine in the order seed %i draws each end as the state before them says, leave the fleet it says, and keep their lines in the journal',
        async (seed) => {
            // Given - a whole engine over an emulated system, and eighty calls on two machines
            const { engine, place } = await openedOver('linux');
            const steps = ordered(drawer(seed), names, 80);

            // When - each is asked in its turn, and the fleet is listed after it
            const [heard, meant, asked]: [string[], string[], string[]] = [[], [], []];
            for (const step of steps) {
                asked.push(step.line);
                const end = ended(await call(place, step.line));
                const listed = await rows(place, 'machines.list', 'machines', ['name', 'state']);
                const fleet = listed.filter((row) => !row.startsWith('This Mac')).toSorted();
                heard.push([end, ...fleet].join(', '));
                meant.push([step.ends, ...listing(step.after)].join(', '));
                if (heard.at(-1) !== meant.at(-1)) {
                    break;
                }
            }

            // Then - every call ended as it had to, up to the last, and the journal holds each act once, in order
            const last = heard.length;
            const path = asked.join('\n');
            expect({ last, path, said: heard.at(-1) }).toStrictEqual({
                last: steps.length,
                path,
                said: meant.at(-1),
            });
            const lines = await rows(place, 'journal.show', 'lines', [
                'call',
                'outcome',
                'failure',
            ]);
            expect(lines).toStrictEqual(steps.flatMap(({ journaled }) => journaled ?? []));
            await engine.stdin.end();
        },
        60_000,
    );
});
