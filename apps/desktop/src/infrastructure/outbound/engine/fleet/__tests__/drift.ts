import type { Transport } from '../../watched.ts';
import { line } from './bench.ts';

// value: a row of a Machinefile (packages/core/machine/overview/contract/rows.ts, `Row`), of what the window reads of it.
type Row = {
    readonly fix?: string;
    readonly handmade?: Readonly<Record<'fix' | 'state' | 'why', string>>;
    readonly have?: string;
    readonly item: string;
    readonly kind: 'check' | 'item' | 'key' | 'later';
    readonly latest?: string;
    readonly manager?: string;
    readonly signin?: string;
    readonly state: string;
    readonly want?: string;
    readonly why?: string;
};
type Step = Readonly<Record<string, boolean | string>>;

// value: rows as `machinefile.list` answers them for one machine.
export const app = (name: string, state: string, more: Partial<Row> = {}): Row => ({
    item: `@spwn/${name}`,
    kind: 'item',
    state,
    ...more,
});
export const check = (name: string, state: string, more: Partial<Row> = {}): Row => ({
    item: name,
    kind: 'check',
    state,
    ...more,
});
export const KEY: Row = { item: 'settings', kind: 'key', state: 'changed' };

export const installs = (name: string, version = '1.0'): Step => ({
    does: `install ${name} (${version}) with mise for @spwn/${name}`,
    key: 'plugins',
    run: `mise use ${name}`,
});
export const SETTING: Step = {
    does: 'set the timezone to UTC',
    key: 'settings',
    run: 'timedatectl',
};

// value: the answer whole (packages/core/machine/machinefile/contract/documents.ts, `Listing`): the rows are its file's.
export const listing = (rows: readonly Row[], matches = false) => ({
    files: [{ file: 'dev.yaml', matches, rows, source: 'project' }],
    machine: 'domekitchen-linux',
});

type World = {
    // value: the files of its Library, as `library.list` gives them.
    readonly library?: readonly object[];
    readonly lines?: readonly object[];
    readonly machines: readonly object[];
    // value: the operations it runs, as `operations.list` gives them.
    readonly operations?: readonly object[];
    readonly rows: readonly Row[];
    // value: the calls it never answers.
    readonly silent?: readonly string[];
    readonly steps: readonly Step[];
};

// value: an engine that answers a machine's Machinefile, its plan and the journal at once, and hands any other call on.
export function drifting(next: Transport, world: () => World): Transport {
    return (call, input, tell, word) => {
        const {
            library = [],
            lines = [],
            machines,
            operations = [],
            rows,
            silent = [],
            steps,
        } = world();
        const { only } = input;
        const answers: Readonly<Record<string, () => object>> = {
            'journal.show': () => ({ answer: { lines } }),
            'library.list': () => ({
                answer: {
                    sources: [{ kinds: [{ files: library, kind: 'plugin' }], source: 'spwn' }],
                },
            }),
            'machinefile.apply': () => ({ answer: {} }),
            'machinefile.list': () => ({ answer: listing(rows, steps.length === 0) }),
            'machinefile.plan': () => ({
                answer: {
                    digest: only === undefined ? 'aaaaaaaaaaaaaaaa' : 'bbbbbbbbbbbbbbbb',
                    steps: steps.filter(({ key }) => only === undefined || key === only),
                },
            }),
            'machines.show': () => ({ answer: { name: input.name, seen: 'ffffffffffffffff' } }),
            'operations.list': () => ({ answer: { operations } }),
            'machines.list': () => ({ answer: { machines } }),
        };
        const close = next(call, input, tell, word);
        const answer = answers[call];
        if (answer !== undefined && !silent.includes(call)) {
            tell(line(answer()));
        }
        return close;
    };
}
