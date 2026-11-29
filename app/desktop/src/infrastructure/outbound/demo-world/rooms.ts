import type { Asked } from '../../../application/gateway/engine.ts';
import type { Block, PageDocument } from '../../../application/page/document.ts';
import { badge, call, marked, opening, quiet } from './cells.ts';
import type { House } from './houses.ts';
import { libraried, machinefiled, written } from './shelves.ts';

// value: the kinds a plugin of a machine is of, in the order of the tabs, the first holding them all.
const KINDS = [
    { id: 'all', label: 'All', said: '' },
    { id: 'applications', label: 'Applications', said: 'application' },
    { id: 'settings', label: 'Settings', said: 'setting' },
    { id: 'machine', label: 'Machine settings', said: 'machine setting' },
] as const;

type Carried = readonly [
    name: string,
    kind: 1 | 2 | 3,
    machine: string,
    from: string,
    kept: boolean,
];

// value: the plugins the machines of the reference carry: each its name, its kind, its machine, where it comes
// value: from, and whether the file of its machine declares it.
const CARRIED: readonly Carried[] = [
    ['git', 1, 'linux-dev', 'pack web-development', true],
    ['zed', 1, 'linux-dev', 'pack web-development', true],
    ['tailscale', 1, 'macos-dev', 'pack remote-access', true],
    ['ghostty', 1, 'linux-dev', 'added by hand', false],
    ['git-signing', 2, 'linux-dev', 'pack web-development', true],
    ['zed keymap', 2, 'macos-dev', 'added by hand', false],
    ['keyboard and dock', 3, 'macos-dev', 'template Design bench', true],
];

/** The plugins a house carries, under the tab asked. */
export function plugins(house: House, asked: Asked): PageDocument {
    const picked = Math.max(
        0,
        KINDS.findIndex((kind) => kind.id === asked.tabs),
    );
    return {
        actions: [opening('Add from the Library', libraried('machine'), 'primary')],
        blocks: [
            {
                columns: ['Plugin', 'Kind', 'From', 'State'],
                kind: 'table',
                none: `No plugin of this kind on ${house.name}. Add one from the Library, or declare it in its Machinefile.`,
                rows: CARRIED.filter(
                    ([, kind, machine]) =>
                        machine === house.name && (picked === 0 || kind === picked),
                ).map(([name, kind, , from, kept]) => [
                    marked('plugin', name),
                    quiet(KINDS[kind].said),
                    quiet(from),
                    kept ? badge('ok', 'In its file') : badge('warn', 'Not in its file'),
                ]),
                title: '',
            },
        ],
        says: house.says,
        tabs: {
            options: KINDS.map(({ id, label }) => ({ id, label })),
            picked: KINDS[picked]?.id ?? 'all',
        },
    };
}

const PLAN = 'Apply would remove ghostty and reset git-signing. Or take both lines into the file.';

// value: what differs on the machines of the reference from the file each follows, and what an apply would do.
const DRIFT: readonly Block[] = [
    {
        aside: { kind: 'badge', text: '2 lines', tone: 'warn' },
        kind: 'code',
        lines: [
            { change: 'added', text: '+ ghostty: not in the file' },
            { change: 'changed', text: '~ git-signing: set by hand' },
        ],
        title: 'Drift',
    },
    {
        aside: { kind: 'badge', text: 'Nothing to install', tone: 'ok' },
        kind: 'words',
        text: PLAN,
        title: 'Plan',
    },
];

/** The Machinefile a house follows, as it is written, beside what drifted from it; a Mac follows none. */
export function machinefile(house: House): PageDocument {
    const file = house.follows;
    if (file === undefined) {
        return {
            blocks: [],
            none: 'A Mac is not made from a file. The machines it runs are.',
            says: house.says,
        };
    }
    return {
        actions: [
            call('Apply', 'machinefile.apply', {
                asks: {
                    detail: PLAN,
                    kind: 'yes',
                    label: 'Apply',
                    title: `Apply ${file} to ${house.name}?`,
                },
                target: house.name,
                weight: 'primary',
            }),
            call('Plan', 'machinefile.plan', { target: house.name }),
        ],
        blocks: [
            {
                kind: 'split',
                main: [
                    {
                        across: 1,
                        cards: [
                            {
                                label: file,
                                line: `Machinefile · machinefiles/${file}.yaml · your folder`,
                                mark: 'file',
                                nested: false,
                                opens: machinefiled(file),
                                trailing: 'Open in the Library',
                            },
                        ],
                        kind: 'cards',
                        title: '',
                    },
                    {
                        aside: { kind: 'badge', text: 'Applied 2 h ago', tone: 'ok' },
                        kind: 'code',
                        lines: written(file),
                        title: `${file}.yaml`,
                    },
                ],
                side: DRIFT,
            },
        ],
        says: house.says,
    };
}
