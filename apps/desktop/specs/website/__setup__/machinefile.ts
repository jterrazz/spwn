import refusals from '../../../src/infrastructure/outbound/engine/fleet/refusals.generated.json' with { type: 'json' };
import type { Heard } from '../../../src/infrastructure/outbound/engine/watched.ts';

// value: the Machinefiles an address asks for, each a state of their page a person can meet.
export type Asked = 'fault' | 'giving' | 'late' | 'refused' | 'returned' | 'rich' | 'simple';

export const ASKED: readonly Asked[] = [
    'fault',
    'giving',
    'late',
    'refused',
    'returned',
    'rich',
    'simple',
];

export const line = (said: unknown): Heard => ({ kind: 'line', line: JSON.stringify(said) });

export const FILE = '@yours/web-app';
const FOLDER = '/Users/you/.local/share/spwn/library/machinefiles';
const spwn = (name: string, title: string) => ({ name: `@spwn/${name}`, source: 'spwn', title });
const here = (name: string, title: string) => ({ ...spwn(name, title), from: FILE });

// value: the plugins a change of the file can move, by the names the engine finds them.
export const PLUGINS: Readonly<Record<string, string>> = {
    '@spwn/bun': 'Bun',
    '@spwn/gh': 'GitHub',
    '@spwn/git': 'Git',
    '@spwn/postgresql-client': 'PostgreSQL client',
    '@spwn/ripgrep': 'ripgrep',
};

export const BARE = {
    extends: [],
    file: FILE,
    image: { from: FILE, name: '@spwn/ubuntu-24.04' },
    others: [],
    packs: [],
    path: `${FOLDER}/web-app.yaml`,
    plugins: [],
    refused: [],
    size: { cpus: 4, disk: '40G', from: FILE, memory: '8G' },
    summary: 'Build the site and check it in a browser.',
    writable: true,
};

const RICH = {
    ...BARE,
    extends: ['@spwn/developer'],
    image: { from: '@spwn/developer', name: '@spwn/ubuntu-24.04' },
    others: [{ from: FILE, key: 'settings' }],
    packs: [
        {
            ...here('agent-base', 'Agent base'),
            plugins: [spwn('jq', 'jq'), spwn('ripgrep', 'ripgrep')],
        },
    ],
    size: { cpus: 4, disk: '60G', from: '@spwn/developer', memory: '8G' },
};

const COMPOSED: Readonly<Record<Asked, object>> = {
    fault: {
        ...BARE,
        image: undefined,
        refused: [
            {
                place: 'plugins',
                says: 'a plugin to install, or one it requires, is held by no source of the Library: @spwn/postgress. Did you mean @spwn/postgresql-client?',
                write: 'name a plugin `spwn library list` shows, or add the source that holds it',
            },
        ],
        size: undefined,
    },
    giving: {
        ...BARE,
        protected: { from: FILE, value: true },
        scopes: { from: FILE, names: ['machines:manage'] },
    },
    late: RICH,
    refused: RICH,
    returned: RICH,
    rich: RICH,
    simple: BARE,
};

const HELD: Readonly<Record<Asked, readonly string[]>> = {
    fault: ['@spwn/git'],
    giving: ['@spwn/git'],
    late: ['@spwn/git', '@spwn/bun'],
    refused: ['@spwn/git', '@spwn/bun'],
    returned: ['@spwn/git', '@spwn/bun'],
    rich: ['@spwn/git', '@spwn/bun'],
    simple: ['@spwn/git'],
};

export const failure = (
    { code, when }: { readonly code: string; readonly when: string },
    subject: string,
) => line({ failure: { code, repair: '', subject, type: 'refused', when } });

const textOf = (plugins: readonly string[], isRich: boolean): string =>
    [
        `summary: ${BARE.summary}`,
        ...(isRich
            ? ['extends: "@spwn/developer"', 'packs: ["@spwn/agent-base"]']
            : ['image: "@spwn/ubuntu-24.04"']),
        'plugins:',
        ...plugins.map((name) => `  - "${name}"`),
        '',
    ].join('\n');

const namesIn = (one: unknown): readonly string[] => (Array.isArray(one) ? one.map(String) : []);

function stepsOf(held: readonly string[], add: readonly string[], drop: readonly string[]) {
    return [
        ...add.map((name, at) => `Add line ${String(4 + held.length + at)}:   - "${name}"`),
        ...drop.map((name) => `Drop line ${String(4 + held.indexOf(name))}:   - "${name}"`),
        'Machinefiles it touches: @yours/web-app, @yours/web-app-nightly',
        'Machines that follow one, none changed until you apply: dev, ios-build, books',
        'These files cannot be read, and may name it too: @machines/release-runner',
        ...(drop.length === 0
            ? []
            : [
                  'Nothing is uninstalled from a machine: review its plan to remove what the file no longer names',
              ]),
    ];
}

type Input = Readonly<Record<string, unknown>>;

// value: one file as it stands: its plugins, the mark of its text, and whether nobody else writes it any more.
type Standing = { isAlone: boolean; plugins: readonly string[]; sum: string };

const isBare = (asked: Asked): boolean => ['fault', 'giving', 'simple'].includes(asked);

const composedOf = (asked: Asked, { plugins, sum }: Standing) => ({
    ...COMPOSED[asked],
    plugins: [
        ...(isBare(asked)
            ? []
            : [{ ...spwn('claude-code', 'Claude Code'), from: '@spwn/developer' }]),
        ...plugins.map((name) => ({
            from: FILE,
            name,
            source: 'spwn',
            title: PLUGINS[name] ?? name,
        })),
    ],
    sum,
});

function changedBy(asked: Asked, file: Standing, input: Input, isPlan: boolean): Heard {
    if (!file.isAlone && asked === 'returned') {
        file.isAlone = true;
        return failure(refusals.unwritten.meanwhile, FILE);
    }
    if (!file.isAlone) {
        Object.assign(file, {
            isAlone: true,
            plugins: [...file.plugins, '@spwn/gh'],
            sum: 'sum-2',
        });
    }
    if (input.seen !== file.sum) {
        return failure(refusals.unwritten.meanwhile, FILE);
    }
    const [add, drop] = [namesIn(input.add), namesIn(input.drop)];
    if (asked === 'refused') {
        return failure(
            refusals.unwritten.throughPack,
            `${drop[0] ?? add[0] ?? ''} comes from @spwn/agent-base`,
        );
    }
    if (isPlan) {
        return line({ answer: { steps: stepsOf(file.plugins, add, drop), writes: [BARE.path] } });
    }
    file.plugins = [...file.plugins.filter((name) => !drop.includes(name)), ...add];
    file.sum = `${file.sum}+`;
    return line({ answer: { file: FILE, path: BARE.path } });
}

const plannedFor = (machine: unknown) => ({
    differences: ['Bun 1.3 is not installed'],
    digest: '6f5fd6b874e3a3ad',
    file: FILE,
    machine,
    steps: [{ does: 'install bun 1.3', key: 'plugins', run: 'mise use bun@1.3' }],
});

// value: what the press of a file gives, as the engine writes its steps: the machine it is for has no name yet.
const GIVEN = [
    {
        does: 'let the machine create, change and delete machines',
        key: 'spwn',
        run: 'record scopes machines:manage ',
    },
    { does: 'protect the machine', key: 'protected', run: 'record protected true ' },
];

const previewOf = (asked: Asked, plugins: readonly string[]) => ({
    coverable: true,
    digest: '0123456789abcdef',
    file: FILE,
    plugins: plugins.map((name) => ({
        admin: false,
        fetches: [],
        name,
        packages: [{ version: '1.0' }],
    })),
    steps: asked === 'giving' ? GIVEN : [],
    unknown: [],
    values: [
        { from: FILE, key: 'image', value: '@spwn/ubuntu-24.04' },
        {
            from: FILE,
            key: 'size',
            value: { cpus: 4, disk: isBare(asked) ? '40G' : '60G', memory: '8G' },
        },
    ],
});

/**
 * An engine with one file, which writes what it is asked to and refuses a text it no longer holds. In `late`, somebody
 * writes the file just before the first change is read; in `returned`, they put its text back at once. A call it does not hold is answered by nothing.
 */
export function engineOf(asked: Asked) {
    const file: Standing = {
        isAlone: asked !== 'late' && asked !== 'returned',
        plugins: HELD[asked],
        sum: 'sum-1',
    };
    const answers: Readonly<Record<string, (input: Input) => unknown>> = {
        'library.show': () => ({
            path: BARE.path,
            text: textOf(file.plugins, COMPOSED[asked] === RICH),
        }),
        'machinefile.list': ({ machine }) =>
            machine === undefined
                ? undefined
                : {
                      files: [{ file: FILE, matches: machine !== 'dev', source: '@yours' }],
                      machine,
                  },
        'machinefile.plan': ({ machine }) => plannedFor(machine),
        'machinefile.preview': () => previewOf(asked, file.plugins),
        'machinefile.show': () => composedOf(asked, file),
    };
    return (call: string, input: Input, isPlan: boolean): Heard | undefined => {
        if (call === 'library.change') {
            return changedBy(asked, file, input, isPlan);
        }
        const answer = answers[call]?.(input);
        return answer === undefined ? undefined : line({ answer });
    };
}
