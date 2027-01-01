import type { Context } from '@spwn/core/kernel/confirmation/context';
import { held as failure } from '@spwn/core/kernel/failure/failure';

import type { ChangeInput } from '../../contract/inputs.ts';
import type {
    Folders,
    Following,
    Judge,
    Verdict,
} from '../../internal/application/gateway/gateways.ts';
import { Library } from '../../internal/application/library.ts';
import type { Parts } from '../../internal/domain/composed.ts';
import { Mapped } from './filesystem.adapter.ts';
import { foldersOf, followedOf, yoursOf } from './held.ts';
import { reachable, shipped } from './sources.ts';

const nothing: ChangeInput = {
    add: null,
    cpus: '',
    disk: '',
    drop: null,
    extends: '',
    image: '',
    memory: '',
    name: '',
    own: '',
    seen: '',
};

export function changing(name: string, change: Partial<ChangeInput>): ChangeInput {
    return { ...nothing, ...change, name };
}

export async function refusal(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return 'none';
    } catch (error) {
        return failure(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
}

const dev = `kind: machinefile
summary: Dev.
image: '@spwn/ubuntu'
packs:
  - '@spwn/agent-ready' # the agents
size: { cpus: 2, memory: 4G } # small
`;

const base = `kind: machinefile
summary: Base.
image: '@spwn/ubuntu'
packs: [tools-base]
plugins: [lint, { name: node, version: '24' }]
size: { cpus: 2, memory: 4G }
`;

const web = `kind: machinefile
summary: Web.
extends: '@fleet/base'
`;

function plugin(summary: string): string {
    return `kind: plugin\nsummary: ${summary}\n`;
}

// value: what the files of the world say once their parents are resolved, as the brick that plans a Machinefile does.
const given = new Map([
    [
        '@fleet/web',
        new Map([
            ['packs', { document: '["tools-base"]', file: '@fleet/base' }],
            [
                'plugins',
                { document: '["lint",{"name":"node","version":"24"}]', file: '@fleet/base' },
            ],
            ['size', { document: '{"cpus":2,"memory":"4G"}', file: '@fleet/base' }],
        ]),
    ],
]);

// value: what each machine of the Mac follows: one by its name, one by its path, and one a file of his.
const follow: Following = async () =>
    await Promise.resolve([
        { file: '@fleet/web', machine: 'one' },
        { file: '/work/fleet/machinefiles/base.yaml', machine: 'two' },
        { file: 'dev', machine: 'three' },
    ]);

type Asked = {
    // value: the name the brick that plans says nothing holds.
    readonly absent?: string;
    // value: whether a second shared folder is followed, and is not there.
    readonly away?: boolean;
    // value: the folders opened, in place of the one named `fleet`.
    readonly fleets?: readonly { readonly name: string; readonly path: string }[];
    readonly following?: Following;
    readonly judge?: (raw: string) => readonly string[];
    readonly saves?: number;
    // value: why the folder of his does not take the text it is given.
    readonly torn?: Error;
    // value: what the brick that plans says of a file and its text, in place of what the world says.
    readonly verdict?: (file: string, raw: string | undefined) => undefined | Verdict;
};

// value: a Machinefile that is made of nothing.
const bare: Parts = { extends: [], others: [], packs: [], plugins: [] };

const image = new TextEncoder().encode('kind: image\nsummary: An image.\n');

// value: the files of the shared folder.
function shared(): Mapped {
    return new Mapped({
        'machinefiles/base.yaml': base,
        'machinefiles/web.yaml': web,
        'packs/odd.yaml': '{ kind: pack, summary: Odd. }\n',
        'packs/tools-base.yaml': 'kind: pack\nsummary: Base tools.\n\n',
        'plugins/lint.yaml': plugin('Lint.'),
        'plugins/node.yaml': plugin('Node.'),
    });
}

// value: what the disk answers when a file is made in a folder he opened, none when it makes it.
type Fails = { create?: Error };

const failing = (folders: Folders, fails: Fails): Folders => ({
    ...folders,
    place: async (path) => {
        const opened = await folders.place(path);
        return {
            ...opened,
            create: async (...made) => {
                if (fails.create !== undefined) {
                    throw fails.create;
                }
                await opened.create(...made);
            },
        };
    },
});

// value: the brick that plans, as the world has it judge the text a file holds or is asked to hold.
function judgingOf(
    held: { library?: Library },
    { absent, judge, verdict }: Pick<Asked, 'absent' | 'verdict'> & Required<Pick<Asked, 'judge'>>,
): Judge {
    return async (context: Context, file) => {
        const shown = file.includes('/app/')
            ? undefined
            : await held.library?.show(context, { name: file });
        const refused = judge(shown?.text ?? '');
        return (
            verdict?.(file, shown?.text) ?? {
                ...(absent === undefined || refused.length === 0 ? {} : { absent }),
                given: given.get(file) ?? new Map(),
                parts: async () => await Promise.resolve(bare),
                reached: [file],
                refused,
            }
        );
    };
}

// value: a Library over files of his, a shared folder and what ships; `saves` is how many times someone else saves the
// file just before it is written.
export function world({
    away = false,
    fleets = [{ name: 'fleet', path: '/work/fleet' }],
    following = follow,
    judge = () => [],
    saves = 0,
    torn,
    ...rest
}: Asked = {}) {
    const yours = new Mapped({
        'machinefiles/dev.yaml': dev,
        'packs/tools.yaml': 'kind: pack\nsummary: Tools.\n',
        'packs/torn.yaml': 'kind: [\n',
    });
    const fleet = shared();
    const ships = shipped();
    for (const name of ['ubuntu', 'macos']) {
        ships.files.set(`images/${name}.yaml`, image);
    }
    const place = yoursOf(yours, new Map(), false);
    let saved = 0;
    const replace: typeof place.replace = async (context, file, text) => {
        if (saved < saves) {
            saved += 1;
            const theirs = `${yours.text(file)}# saved ${String(saved)}\n`;
            yours.files.set(file, new TextEncoder().encode(theirs));
        }
        await (torn === undefined ? place.replace(context, file, text) : Promise.reject(torn));
    };
    const held: { library?: Library } = {};
    const judging = judgingOf(held, { ...rest, judge });
    const fails: Fails = {};
    const opened = Object.fromEntries(fleets.map(({ path }) => [path, fleet] as const));
    held.library = new Library({
        copies: reachable(),
        folders: failing(foldersOf(opened), fails),
        followed: followedOf(
            [...(away ? [{ name: 'away', path: '/work/away' }] : []), ...fleets],
            false,
        ),
        following,
        judge: judging,
        shipped: ships,
        yours: { ...place, replace },
    });
    return { fails, fleet, library: held.library, yours };
}
