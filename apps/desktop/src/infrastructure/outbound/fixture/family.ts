import refusals from '../engine/fleet/refusals.generated.json' with { type: 'json' };
import type { Guest } from './macs.ts';

// value: what an engine keeps of a machine another one made, and of what it was let ask.
export type Kin = {
    readonly door?: string;
    // value: a check of it that fails.
    readonly fails?: string;
    readonly maker?: {
        readonly creation: string;
        readonly gone?: true;
        readonly id: string;
        readonly name: string;
    };
    readonly protected?: true;
    readonly scope?: 'machines:manage' | 'machines:use';
};

const created = (id: string): string => `${id}@1796000000000`;

const kin = (id: string, state: Guest['state'], more: Kin, file = '@spwn/developer'): Guest => ({
    cpus: 4,
    disk: 24,
    file,
    id,
    memory: 8,
    state,
    system: 'linux',
    ...more,
});

const by = (id: string, more: { readonly gone?: true } = {}): Kin => ({
    maker: { creation: created(id), id, name: id, ...more },
});

const LONG = ['orchestrator', 'reviewer', 'checker'].map((role) =>
    `${role}-of-the-nightly-integration-tests-for-the-northern-region-office`.slice(0, 60),
);
const [LEAD = '', SECOND = '', THIRD = ''] = LONG;

const MANAGES: Kin = { protected: true, scope: 'machines:manage' };
const DEV = kin('dev', 'running', MANAGES);
const BOOKS = kin('books', 'stopped', {}, '@spwn/bookkeeper');
const FULL =
    'its disk is full, so it has not got the program of this Spwn: free some room, then restart it';

// value: the machines of a Mac where machines make machines, by the word that asks for them.
export const KIN: Readonly<Record<string, readonly Guest[]>> = {
    child: [DEV, BOOKS, kin('tests', 'running', by('dev'))],
    family: [
        DEV,
        BOOKS,
        kin('tests', 'running', { ...by('dev'), door: FULL, scope: 'machines:manage' }),
        kin('tests-linux', 'running', { ...by('tests'), fails: 'Git' }),
        kin('tests-macos', 'stopped', by('tests')),
        kin('preview', 'running', { ...by('dev'), scope: 'machines:use' }),
    ],
    long: [
        kin(LEAD, 'stopped', MANAGES),
        kin(SECOND, 'running', { ...by(LEAD), scope: 'machines:manage' }),
        kin(THIRD, 'stopped', by(SECOND)),
    ],
    loop: [
        kin('dev', 'running', by('books')),
        kin('books', 'stopped', by('dev')),
        kin('alone', 'running', by('alone')),
        kin('lost', 'running', by('nobody')),
        kin('tests', 'running', by('dev')),
    ],
    deep: [
        DEV,
        kin('tests', 'running', by('dev')),
        kin('tests-linux', 'running', by('tests')),
        kin('tests-linux-arm', 'stopped', by('tests-linux')),
    ],
    halted: [
        kin('dev', 'stopped', MANAGES),
        kin('tests', 'running', by('dev')),
        kin('preview', 'stopped', by('dev')),
    ],
    orphans: [DEV, BOOKS, kin('tests', 'running', by('builder', { gone: true }))],
};

const HOUR = 3_600_000;

const asked = (
    at: number,
    machine: string,
    [call, target]: readonly [string, string],
    more: object = {},
) => ({
    actor: 'machine',
    at: new Date(at).toISOString(),
    call,
    creation: created(machine),
    machine,
    outcome: 'done',
    target,
    took: 2600,
    ...more,
});

const refused = (times: number) => ({
    failure: refusals.scopeMissing,
    needs: 'machines:manage',
    outcome: 'refused',
    times,
});

// value: what a file of those machines is made of, as the engine reads it.
const fileOf = (file: unknown): object => ({
    extends: [],
    file,
    others: [],
    packs: [],
    plugins: [],
    protected: { from: file, value: true },
    refused: [],
    scopes: { from: file, names: ['machines:manage'] },
    writable: false,
});

// value: what those machines did and were refused, as the journal of an engine keeps it.
function kinCalls(held: string, at: number): readonly object[] {
    const [lead, second] = held === 'long' ? [LEAD, SECOND] : ['dev', 'tests'];
    const looks = held === 'family' ? 'preview' : second;
    return [
        asked(at - HOUR, looks, ['machines.create', 'scratch'], refused(214)),
        asked(at - 1.5 * HOUR, second, ['machines.delete', lead], {
            failure: refusals.shielded,
            outcome: 'refused',
            times: 3,
        }),
        asked(at - 2 * HOUR, lead, ['machines.restart', second]),
        ...['tests-macos', 'tests-linux'].map((target, i) =>
            asked(at - (3 + i) * HOUR, second, ['machines.create', target]),
        ),
        asked(at - 5 * HOUR, lead, ['machines.create', 'preview']),
        asked(at - 26 * HOUR, held === 'orphans' ? 'builder' : lead, ['machines.create', second]),
    ];
}

// value: what an engine with such machines answers beyond its usual answers, nothing for a Mac without.
export function kinOf(
    held: string | undefined,
    at: number,
    usual: (at: number) => readonly object[],
): (call: string, input: Readonly<Record<string, unknown>>) => object | undefined {
    if (held === undefined || KIN[held] === undefined) {
        return () => undefined;
    }
    const lines = [...kinCalls(held, at), ...usual(at)];
    return (call, input) => {
        if (call === 'journal.show') {
            return { lines };
        }
        return call === 'machinefile.show' ? fileOf(input.machinefile) : undefined;
    };
}
