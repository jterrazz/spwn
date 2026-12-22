import type { Handler } from '@spwn/core/kernel/call/call';
import { byBytes } from '@spwn/core/kernel/call/json';
import { Program } from '@spwn/core/kernel/command/command';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Exit } from '@spwn/core/kernel/failure/failure';

import { over } from '../../../composition.ts';
import { errNotExist } from '../../../contract/ports.ts';
import type { Filesystem } from '../../../contract/ports.ts';
import { errExists, errTaken } from '../../../internal/application/gateway/gateways.ts';
import type { Followed, Source, Yours } from '../../../internal/application/gateway/gateways.ts';
import { Library } from '../../../internal/application/library.ts';
import { same } from '../../../internal/domain/address.ts';
import { joined } from '../../../internal/domain/filesystem.ts';
import { Clones } from '../__setup__/clones.adapter.ts';
import { Copies } from '../__setup__/copies.adapter.ts';
import { Mapped } from '../__setup__/filesystem.adapter.ts';
import { gadgets, reachable, shipped, tools } from '../__setup__/sources.ts';

// value: the failure a broken fake answers with.
const errOnFire = new Error('the disk is on fire');

// value: the owner's files in memory, rooted at `/yours`, with the folders he names. A write to a path that holds
// anything is errExists, and the path is left as it was; broken fails every write.
function yoursOf(files: Mapped, folders: ReadonlyMap<string, Filesystem>, broken: boolean): Yours {
    return {
        create: async (context, file, text) => {
            if (broken) {
                throw errOnFire;
            }
            const there = await files.stat(context, file).then(
                () => true,
                () => false,
            );
            if (there) {
                throw errExists;
            }
            files.files.set(file, text.slice());
        },
        createEntry: async (context, entry) => {
            if (broken) {
                throw errOnFire;
            }
            const beside = entry.beside === undefined ? [] : [entry.beside];
            const laid = [
                ...beside.map(({ data, name }) => [name, data] as const),
                ...[...entry.files].map(([at, data]) => [`${entry.folder}/${at}`, data] as const),
            ];
            const there = await files.stat(context, entry.folder).then(
                () => true,
                () => false,
            );
            if (there || laid.some(([at]) => files.files.has(at))) {
                throw errExists;
            }
            for (const [at, data] of laid) {
                files.files.set(at, data.slice());
            }
        },
        folder: async (_context, path) => {
            const named = folders.get(path);
            if (named === undefined) {
                throw errNotExist;
            }
            return await Promise.resolve(named);
        },
        tree: () => files,
        where: (file) => joined('/yours', file),
    };
}

// value: the sources followed, in memory, keyed by name; broken fails every read and write.
function followedOf(held: readonly Source[], broken: boolean): Followed {
    const sources = new Map(held.map((one) => [one.name, one]));
    const holds = async (): Promise<void> => {
        await (broken ? Promise.reject(errOnFire) : Promise.resolve());
    };
    return {
        follow: async (_context, one) => {
            await holds();
            const before = sources.get(one.name);
            if (before !== undefined && !same(before.address, one.address)) {
                throw errTaken;
            }
            sources.set(one.name, one);
        },
        forget: async (_context, name) => {
            await holds();
            sources.delete(name);
        },
        get: async (_context, name) => {
            await holds();
            const one = sources.get(name);
            return one === undefined
                ? [{ address: '', commit: '', folder: '', name: '' }, false]
                : [one, true];
        },
        list: async () => {
            await holds();
            return [...sources.keys()].toSorted(byBytes).flatMap((name) => sources.get(name) ?? []);
        },
    };
}

function callsOf(
    yours: Yours,
    followed: Followed,
    copies: Copies,
    clones = new Clones(),
): readonly Handler[] {
    return over(new Library({ clones, copies, followed, shipped: shipped(), yours }));
}

const fleet = 'git@github.com:acme/fleet.git';

// value: the clones the owner keeps: `/work/fleet`, whose HEAD moved from f0 to f1, `/work/theirs`, another user's,
// and two whose origin is no address the Library follows: a path, and one that carries a sign-in.
function kept(): Clones {
    const clones = new Clones();
    const commits = new Map([
        ['f0', new Mapped({ 'plugins/fmt.yaml': 'kind: plugin\nsummary: Old.\n' })],
        ['f1', new Mapped({ 'plugins/fmt.yaml': 'kind: plugin\nsummary: Fmt.\n' })],
    ]);
    const one = { commits, foreign: false, head: 'f1', origin: fleet };
    clones.held.set('/work/fleet', one);
    clones.held.set('/work/theirs', { ...one, foreign: true });
    clones.held.set('/work/other', one);
    clones.held.set('/work/strange', { ...one, origin: 'git@github.com:acme/strange.git' });
    clones.held.set('/work/local', { ...one, origin: 'file:///srv/fleet' });
    clones.held.set('/work/signed', {
        ...one,
        origin: 'https://me:token@github.com/acme/fleet.git',
    });
    return clones;
}

// value: a world whose record holds clones, each by its name, its path and its commit, over the clones the owner
// keeps.
function clonedWorld(...held: readonly (readonly [string, string, string])[]): readonly Handler[] {
    const sources = held.map(([name, clone, commit]) => ({
        address: fleet,
        clone,
        commit,
        folder: '',
        name,
    }));
    const yours = yoursOf(new Mapped(), new Map(), false);
    return callsOf(yours, followedOf(sources, false), new Copies(), kept());
}

// value: the worlds the outcomes are told in, over sources in memory: one that answers, one whose disk is on fire,
// one whose record holds a source no copy stands for, one whose files of yours cannot be written, and three whose
// record holds a clone: one whose HEAD moved, one another user's, one that is not there, and one whose record holds a
// clone that reads beside one that is not there.
function worlds(mine: Mapped): Readonly<Record<string, readonly Handler[]>> {
    const broken = new Map([['./broken', new Mapped({ 'gadgets/old.yaml': 'kind: gadget\n' })]]);
    const burnt = yoursOf(new Mapped(), new Map(), true);
    const ghost = { address: tools, commit: 'c0', folder: '', name: 'ghost' };
    return {
        fresh: callsOf(burnt, followedOf([], false), new Copies()),
        ghost: callsOf(
            yoursOf(new Mapped(), new Map(), false),
            followedOf([ghost], false),
            new Copies(),
        ),
        gone: clonedWorld(['fleet', '/work/none', 'f1']),
        moved: clonedWorld(['fleet', '/work/fleet', 'f0']),
        onFire: callsOf(burnt, followedOf([], true), new Copies()),
        some: clonedWorld(['fleet', '/work/fleet', 'f1'], ['gone', '/work/none', 'f1']),
        pathed: clonedWorld(['local', '/work/local', 'f0']),
        signed: clonedWorld(['signed', '/work/signed', 'f0']),
        rehomed: clonedWorld(['fleet', '/work/fleet', 'f0'], ['strange', '/work/strange', 'f0']),
        split: clonedWorld(
            ['astray', '/work/strange', 'f0'],
            ['fleet', '/work/fleet', 'f0'],
            ['gone', '/work/none', 'f1'],
        ),
        theirs: clonedWorld(['theirs', '/work/theirs', 'f1']),
        world: callsOf(yoursOf(mine, broken, false), followedOf([], false), reachable(), kept()),
    };
}

// value: every declared outcome of every call, in the order it is told, one a line: the call, the outcome, the world,
// the words typed, the exit, the answer and the refusal.
const lines = [
    'library.list | done | world | library list --source spwn | 0 | {"sources":[{"source":"spwn","kinds":[{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git."}]},{"kind":"pack","files":[{"name":"@spwn/agent-ready","summary":"Ready."}]}]}]} | ',
    'library.list | library.bad-kind | world | library list --kind gadget | 2 |  | library.bad-kind: gadget',
    'library.list | library.no-source | world | library list --source nope | 2 |  | library.no-source: nope',
    'library.list | library.unreadable | ghost | library list | 1 |  | library.unreadable: ghost: file does not exist',
    String.raw`library.show | done | world | library show @spwn/git | 0 | {"name":"@spwn/git","source":"spwn","kind":"plugin","path":"@spwn/plugins/git.yaml","summary":"Git.","names":[],"usedBy":["web","@spwn/agent-ready"],"text":"kind: plugin\nsummary: Git.\n"} | `,
    'library.show | library.bad-name | world | library show Git | 2 |  | library.bad-name: Git',
    'library.show | library.no-file | world | library show @spwn/mine | 2 |  | library.no-file: @spwn/mine',
    'library.show | library.no-source | world | library show @nope/git | 2 |  | library.no-source: nope',
    'library.show | library.unreadable | ghost | library show @ghost/lint | 1 |  | library.unreadable: ghost: file does not exist',
    'library.new | done | world | library new pack tools | 0 | {"name":"tools","path":"/yours/packs/tools.yaml"} | ',
    'library.new | library.bad-kind | world | library new gadget tools | 2 |  | library.bad-kind: gadget',
    'library.new | library.bad-name | world | library new pack @spwn/tools | 2 |  | library.bad-name: @spwn/tools: a file of yours has a bare name',
    'library.new | library.exists | world | library new plugin web | 2 |  | library.exists: web',
    'library.new | library.unreadable | fresh | library new pack tools | 1 |  | library.unreadable: packs/tools.yaml: the disk is on fire',
    'library.copy | done | world | library copy @spwn/agent-ready | 0 | {"name":"agent-ready","path":"/yours/packs/agent-ready.yaml"} | ',
    'library.copy | library.bad-name | world | library copy @spwn/git My | 2 |  | library.bad-name: My',
    'library.copy | library.no-file | world | library copy @spwn/zed | 2 |  | library.no-file: @spwn/zed',
    'library.copy | library.no-source | world | library copy @nope/zed | 2 |  | library.no-source: nope',
    'library.copy | library.exists | world | library copy @spwn/git mine | 2 |  | library.exists: mine',
    'library.copy | library.unreadable | fresh | library copy @spwn/git | 1 |  | library.unreadable: plugins/git.yaml: the disk is on fire',
    'library.edit | done | world | library edit web | 0 | {"name":"web","path":"/yours/packs/web.yaml"} | ',
    'library.edit | library.bad-name | world | library edit ../web | 2 |  | library.bad-name: ../web',
    'library.edit | library.not-yours | world | library edit @spwn/git | 2 |  | library.not-yours: @spwn/git',
    'library.edit | library.no-file | world | library edit zed | 2 |  | library.no-file: zed',
    'library.validate | done | world | library validate | 0 | {"checked":4} | ',
    'library.validate | library.bad-name | world | library validate Web | 2 |  | library.bad-name: Web',
    'library.validate | library.no-file | world | library validate @spwn/zed | 2 |  | library.no-file: @spwn/zed',
    'library.validate | library.no-source | world | library validate @nope/zed | 2 |  | library.no-source: nope',
    'library.validate | library.invalid | world | library validate ./broken | 2 |  | library.invalid: ./broken\ngadgets/: is no kind of the Library; its folders are images, plugins, packs, templates, machinefiles',
    'library.validate | library.unreadable | world | library validate ./absent | 1 |  | library.unreadable: ./absent: file does not exist',
    'sources.list | done | world | sources list | 0 | {"sources":[]} | ',
    'sources.list | library.unkept | onFire | sources list | 1 |  | library.unkept: the disk is on fire',
    `sources.add | done | world | sources add acme ${tools} | 0 | {"name":"acme","url":"${tools}","folder":"","commit":"c1"} | `,
    `sources.add | library.bad-name | world | sources add Acme ${tools} | 2 |  | library.bad-name: Acme`,
    `sources.add | library.reserved | world | sources add spwn ${tools} | 2 |  | library.reserved: spwn`,
    `sources.add | library.invalid | world | sources add local ${tools} --folder ../outside | 2 |  | library.invalid: ../outside`,
    'sources.add | library.bad-address | world | sources add local file:///srv/tools | 2 |  | library.bad-address: file:///srv/tools',
    'sources.add | library.signed-address | world | sources add acme https://me:secret@github.com/acme/tools.git | 2 |  | library.signed-address: https://…@github.com/acme/tools.git',
    `sources.add | library.taken | world | sources add acme ${gadgets} | 2 |  | library.taken: acme`,
    'sources.add | library.unreachable | world | sources add gone https://github.com/acme/gone.git | 1 |  | library.unreachable: gone: the repository could not be reached or signed in to',
    `sources.add | library.invalid | world | sources add old ${gadgets} | 2 |  | library.invalid: old\ngadgets/: is no kind of the Library; its folders are images, plugins, packs, templates, machinefiles`,
    `sources.add | library.unkept | onFire | sources add acme ${tools} | 1 |  | library.unkept: acme: the disk is on fire`,
    'library.list | done, a shared source | world | library list --source acme | 0 | {"sources":[{"source":"acme","kinds":[{"kind":"plugin","files":[{"name":"@acme/lint","summary":"Lint."}]}]}]} | ',
    `sources.list | done, one followed | world | sources list | 0 | {"sources":[{"name":"acme","url":"${tools}","folder":"","commit":"c1"}]} | `,
    'sources.update | done | world | sources update acme | 0 | {"sources":[{"name":"acme","from":"c1","to":"c1","changed":[]}]} | ',
    'sources.update | library.not-followed | world | sources update nope | 2 |  | library.not-followed: nope',
    'sources.update | library.unreachable | ghost | sources update | 1 |  | library.unreachable: ghost: the repository could not be reached or signed in to',
    'sources.update | library.unkept | onFire | sources update | 1 |  | library.unkept: the disk is on fire',
    'sources.remove | done | world | sources remove acme --yes | 0 | {"name":"acme","pointed":[]} | ',
    'sources.remove | library.not-followed | world | sources remove acme --yes | 2 |  | library.not-followed: acme',
    'sources.remove | library.unkept | onFire | sources remove acme --yes | 1 |  | library.unkept: acme: the disk is on fire',
    `sources.add | done, a clone | world | sources add fleet ${fleet} --clone /work/fleet | 0 | {"name":"fleet","url":"${fleet}","folder":"","commit":"f1","clone":"/work/fleet","moved":false,"dirty":"not counted"} | `,
    'sources.add | library.bad-address, a clone whose origin is a path | world | sources add local --clone /work/local | 2 |  | library.bad-address: local: the origin of /work/local is no address over https or ssh',
    'sources.add | library.signed-address, a clone whose origin signs in | world | sources add signed --clone /work/signed | 2 |  | library.signed-address: signed: the origin of /work/signed carries a sign-in, which is never kept',
    'sources.add | library.clone-foreign | world | sources add theirs --clone /work/theirs | 2 |  | library.clone-foreign: theirs',
    'sources.add | library.unreadable | world | sources add mine --clone work/fleet | 1 |  | library.unreadable: work/fleet: a clone is named by an absolute path at its shortest',
    'sources.add | library.bad-address, a clone of another origin | world | sources add other https://github.com/acme/other.git --clone /work/fleet | 2 |  | library.bad-address: other: the origin of /work/fleet is not https://github.com/acme/other.git',
    'sources.add | library.taken, another clone | world | sources add fleet --clone /work/other | 2 |  | library.taken: fleet',
    `sources.add | library.taken, a copy over a clone | world | sources add fleet ${fleet} | 2 |  | library.taken: fleet`,
    'library.list | library.clone-moved | moved | library list | 2 |  | library.clone-moved: fleet',
    'library.show | library.clone-moved | moved | library show @fleet/fmt | 2 |  | library.clone-moved: fleet',
    'library.copy | library.clone-moved | moved | library copy @fleet/fmt | 2 |  | library.clone-moved: fleet',
    'library.validate | library.clone-moved | moved | library validate @fleet/fmt | 2 |  | library.clone-moved: fleet',
    'library.list | library.clone-foreign | theirs | library list | 2 |  | library.clone-foreign: theirs',
    'library.show | library.clone-foreign | theirs | library show @theirs/fmt | 2 |  | library.clone-foreign: theirs',
    'library.copy | library.clone-foreign | theirs | library copy @theirs/fmt | 2 |  | library.clone-foreign: theirs',
    'library.validate | library.clone-foreign | theirs | library validate @theirs/fmt | 2 |  | library.clone-foreign: theirs',
    `sources.list | done, a clone that moved | moved | sources list | 0 | {"sources":[{"name":"fleet","url":"${fleet}","folder":"","commit":"f0","clone":"/work/fleet","moved":true,"dirty":"not counted"}]} | `,
    `sources.list | done, a clone of another user's | theirs | sources list | 0 | {"sources":[{"name":"theirs","url":"${fleet}","folder":"","commit":"f1","clone":"/work/theirs","fault":"library.clone-foreign"}]} | `,
    `sources.list | done, a clone that reads beside one that is not there | some | sources list | 0 | {"sources":[{"name":"fleet","url":"${fleet}","folder":"","commit":"f1","clone":"/work/fleet","moved":false,"dirty":"not counted"},{"name":"gone","url":"${fleet}","folder":"","commit":"f1","clone":"/work/none","fault":"library.unreadable"}]} | `,
    'sources.update | library.clone-foreign | theirs | sources update | 2 |  | library.clone-foreign: theirs',
    `sources.update | library.unreadable | gone | sources update | 1 |  | library.unreadable: fleet: /work/none: lay it again with \`git clone ${fleet} /work/none\`: /work/none is no clone`,
    `sources.update | library.taken | rehomed | sources update strange | 2 |  | library.taken: strange: /work/strange now comes from git@github.com:acme/strange.git, and it was followed from ${fleet}`,
    `sources.update | library.taken, one updated before it | rehomed | sources update | 2 |  | library.taken: fleet updated, strange not updated: library.taken: strange: /work/strange now comes from git@github.com:acme/strange.git, and it was followed from ${fleet}`,
    `sources.update | library.unreadable, one updated between two that are not | split | sources update | 1 |  | library.unreadable: fleet updated, astray, gone not updated: a source of that name is already followed at another address, and a source is never written over: astray: /work/strange now comes from git@github.com:acme/strange.git, and it was followed from ${fleet}; the files of a source could not be read or written: gone: /work/none: lay it again with \`git clone ${fleet} /work/none\`: /work/none is no clone`,
    'sources.update | library.bad-address | pathed | sources update | 2 |  | library.bad-address: local: the origin of /work/local is no address over https or ssh',
    'sources.update | library.signed-address | signed | sources update | 2 |  | library.signed-address: signed: the origin of /work/signed carries a sign-in, which is never kept',
    'sources.update | done, a clone | moved | sources update fleet | 0 | {"sources":[{"name":"fleet","from":"f0","to":"f1","changed":["plugins/fmt.yaml"],"dirty":"not counted"}]} | ',
    String.raw`library.show | done, a clone | moved | library show @fleet/fmt | 0 | {"name":"@fleet/fmt","source":"fleet","kind":"plugin","path":"@fleet/plugins/fmt.yaml","summary":"Fmt.","names":[],"usedBy":[],"text":"kind: plugin\nsummary: Fmt.\n"} | `,
];

// value: one outcome as a line says it, and as the command told it.
type Told = {
    readonly answered: string;
    readonly call: string;
    readonly exit: Exit;
    readonly outcome: string;
    readonly refused: string;
};

function exitOf(written: string): Exit {
    return written === '1' ? 1 : written === '2' ? 2 : 0;
}

// value: each line told through the command of its world, in order, beside what the line wants.
async function told(
    calls: Readonly<Record<string, readonly Handler[]>>,
): Promise<readonly [readonly Told[], readonly Told[]]> {
    const got: Told[] = [];
    const want: Told[] = [];
    for (const line of lines) {
        const [
            call = '',
            outcome = '',
            world = '',
            args = '',
            exit = '',
            answered = '',
            refused = '',
        ] = line.split(' | ');
        const program = new Program({ calls: calls[world] ?? [], name: 'spwn' });
        const [gotExit, gotAnswer, gotRefusal] = await program.told(background(), args.split(' '));
        got.push({ answered: gotAnswer, call, exit: gotExit, outcome, refused: gotRefusal });
        want.push({
            answered: answered === '' ? '' : `${answered}\n`,
            call,
            exit: exitOf(exit),
            outcome,
            refused,
        });
    }
    return [got, want];
}

describe('outcomes', () => {
    // invariant: every declared outcome of every call of the Library, once, through the command derived from its
    // declaration, over three sources in memory. What the command answers is exact.
    test('testEveryDeclaredOutcomeOfTheLibrary', async () => {
        // Given - the four worlds, the files of yours of the first among them
        const mine = new Mapped({
            'packs/web.yaml': "kind: pack\nsummary: Web.\nplugins: ['@spwn/git', 'mine']\n",
            'plugins/mine.yaml': 'kind: plugin\nsummary: Mine.\n',
        });
        const calls = worlds(mine);

        // When - each outcome is told through the command, in order, and what is proven is gathered
        const [got, want] = await told(calls);
        const proven = new Set(lines.map((line) => line.split(' | ').slice(0, 2).join(' ')));
        const unproven = (calls.world ?? []).flatMap((handler) => {
            const { errors, name } = handler.meta();
            return [`${name} done`, ...errors.map((mode) => `${name} ${mode.code}`)].filter(
                (claimed) => !proven.has(claimed),
            );
        });

        // Then - each answer is the one written, every outcome is proven, and the copy is the shipped file byte for byte
        expect([got, unproven, mine.text('packs/agent-ready.yaml')]).toStrictEqual([
            want,
            [],
            "kind: pack\nsummary: Ready.\nplugins: ['@spwn/git']\n",
        ]);
    });
});
