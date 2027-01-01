import type { Handler } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { program } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import type { Exit } from '@spwn/core/kernel/failure/failure';

import { Copies } from '../../../__tests__/library/copies.adapter.ts';
import { Mapped } from '../../../__tests__/library/filesystem.adapter.ts';
import { foldersOf, followedOf, yoursOf } from '../../../__tests__/library/held.ts';
import { gadgets, reachable, shipped, tools } from '../../../__tests__/library/sources.ts';
import { world as changeable } from '../../../__tests__/library/world.ts';
import { over } from '../../../composition.ts';
import { errNoGit, ForeignError } from '../../../contract/ports.ts';
import type { Followed, Yours } from '../../../internal/application/gateway/gateways.ts';
import { Library } from '../../../internal/application/library.ts';

// value: the machines that follow a file of a source: `dev` follows one of `fleet`.
async function followers(_context: unknown, source: string): Promise<readonly string[]> {
    return await Promise.resolve(source === 'fleet' ? ['dev'] : []);
}

function callsOf(yours: Yours, followed: Followed, copies: Copies): readonly Handler[] {
    const held = folders();
    const library = new Library({
        copies,
        folders: foldersOf(held),
        followed,
        followers,
        shipped: shipped(),
        yours,
    });
    return over(library);
}

// value: the folders of this Mac: `/work/fleet`, whose files call it `fleet` and one of whose files cannot be read,
// `/work/Plain_Notes`, which holds nothing of the Library, `/work/theirs`, another user's, and the home itself.
function folders(): Readonly<Record<string, Error | Mapped>> {
    return {
        '/home': new ForeignError('/home is your home itself', 'closed'),
        '/work/Plain_Notes': new Mapped({ 'README.md': 'Notes.\n', 'docs/one.md': 'One.\n' }),
        '/work/fleet': new Mapped({
            'README.md': 'Fleet.\n',
            'machinefiles/dev.yaml': "kind: machinefile\nsummary: Dev.\nplugins: ['@fleet/fmt']\n",
            'machinefiles/torn.yaml': 'kind: [\n',
            'plugins/fmt.yaml': 'kind: plugin\nsummary: Fmt.\n',
        }),
        '/work/theirs': new ForeignError('others can write /work/theirs', 'folder'),
    };
}

// value: a world whose record holds folders, each by its name and its path.
function openedWorld(...held: readonly (readonly [string, string])[]): readonly Handler[] {
    const sources = held.map(([name, path]) => ({ name, path }));
    const yours = yoursOf(new Mapped(), new Map(), false);
    return callsOf(yours, followedOf(sources, false), new Copies());
}

// value: the worlds the outcomes are told in, over sources in memory: one that answers, one whose disk is on fire,
// one of a Mac with no Git, one whose record holds a source no copy stands for, one whose files of yours cannot be written, and those whose
// record holds a folder: one that reads, one of another user's, and one that reads beside one that is not there.
function worlds(mine: Mapped): Readonly<Record<string, readonly Handler[]>> {
    const broken = new Map([['./broken', new Mapped({ 'plugin/old.yaml': 'kind: plugin\n' })]]);
    const burnt = yoursOf(new Mapped(), new Map(), true);
    const ghost = { address: tools, commit: 'c0', folder: '', name: 'ghost' };
    return {
        busy: over(changeable({ saves: 9 }).library),
        change: over(changeable().library),
        closed: openedWorld(['home', '/home']),
        fresh: callsOf(burnt, followedOf([], false), new Copies()),
        gitless: callsOf(
            yoursOf(new Mapped(), new Map(), false),
            followedOf([ghost], false),
            Object.assign(new Copies(), { fetch: async () => await Promise.reject(errNoGit) }),
        ),
        ghost: callsOf(
            yoursOf(new Mapped(), new Map(), false),
            followedOf([ghost], false),
            new Copies(),
        ),
        live: openedWorld(['fleet', '/work/fleet']),
        onFire: callsOf(burnt, followedOf([], true), new Copies()),
        picky: over(
            changeable({ judge: () => ['size: no machine of this Mac is that small'] }).library,
        ),
        some: openedWorld(['fleet', '/work/fleet'], ['gone', '/work/none']),
        theirs: openedWorld(['theirs', '/work/theirs']),
        world: callsOf(yoursOf(mine, broken, false), followedOf([], false), reachable()),
    };
}

// value: every declared outcome of every call, in the order it is told, one a line: the call, the outcome, the world,
// the words typed, the exit, the answer and the refusal.
const lines = [
    'library.list | done | world | library list --source spwn | 0 | {"sources":[{"source":"spwn","kinds":[{"kind":"plugin","files":[{"name":"@spwn/git","summary":"Git."}]},{"kind":"pack","files":[{"name":"@spwn/agent-ready","summary":"Ready."}]}],"writable":false}]} | ',
    'library.list | library.bad-kind | world | library list --kind gadget | 2 |  | library.bad-kind: gadget',
    'library.list | library.no-source | world | library list --source nope | 2 |  | library.no-source: nope',
    'library.list | library.unreadable | ghost | library list --source ghost | 1 |  | library.unreadable: ghost: file does not exist',
    'library.list | done, one source that cannot be read | ghost | library list --kind pack | 0 | {"sources":[{"source":"yours","kinds":[],"writable":true,"path":"/yours"},{"source":"spwn","kinds":[{"kind":"pack","files":[{"name":"@spwn/agent-ready","summary":"Ready."}]}],"writable":false},{"source":"ghost","kinds":[],"unread":"library.unreadable: ghost: file does not exist","writable":false}]} | ',
    String.raw`library.show | done, one source that cannot be read | ghost | library show @spwn/git | 0 | {"name":"@spwn/git","source":"spwn","kind":"plugin","path":"@spwn/plugins/git.yaml","summary":"Git.","names":[],"touches":[],"usedBy":["@spwn/agent-ready"],"unread":["ghost"],"text":"kind: plugin\nsummary: Git.\n","sum":"8ca66dbc3b71dbcb76ac9e1411fa30baf03baa382dc15d52569df524a1e9e7c4"} | `,
    String.raw`library.show | done | world | library show @spwn/git | 0 | {"name":"@spwn/git","source":"spwn","kind":"plugin","path":"@spwn/plugins/git.yaml","summary":"Git.","names":[],"touches":[],"usedBy":["web","@spwn/agent-ready"],"text":"kind: plugin\nsummary: Git.\n","sum":"8ca66dbc3b71dbcb76ac9e1411fa30baf03baa382dc15d52569df524a1e9e7c4"} | `,
    'library.show | library.bad-name | world | library show Git | 2 |  | library.bad-name: Git',
    'library.show | library.no-file | world | library show @spwn/mine | 2 |  | library.no-file: @spwn/mine',
    'library.show | library.no-source | world | library show @nope/git | 2 |  | library.no-source: nope',
    'library.show | library.unreadable | ghost | library show @ghost/lint | 1 |  | library.unreadable: ghost: file does not exist',
    'library.new | done | world | library new pack tools | 0 | {"name":"tools","path":"/yours/packs/tools.yaml"} | ',
    'library.new | library.bad-kind | world | library new gadget tools | 2 |  | library.bad-kind: gadget',
    'library.new | library.bad-name | world | library new pack @spwn/tools | 2 |  | library.bad-name: @spwn/tools: a file is made in yours, by a bare name, or in a folder you opened',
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
    'library.validate | library.invalid | world | library validate ./broken | 2 |  | library.invalid: ./broken\nplugin/: it is not read: the folder of its kind is `plugins/`',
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
    `sources.add | library.invalid | world | sources add old ${gadgets} | 2 |  | library.invalid: old\nplugin/: it is not read: the folder of its kind is \`plugins/\``,
    `sources.add | library.unkept | onFire | sources add acme ${tools} | 1 |  | library.unkept: acme: the disk is on fire`,
    'library.new | library.bad-name, in an address | world | library new pack @acme/tools | 2 |  | library.bad-name: @acme/tools: a file is made in yours, by a bare name, or in a folder you opened',
    'library.copy | library.bad-name, into an address | world | library copy @spwn/git @acme/git | 2 |  | library.bad-name: @acme/git: a file is made in yours, by a bare name, or in a folder you opened',
    'library.edit | library.not-yours, an address | world | library edit @acme/lint | 2 |  | library.not-yours: @acme/lint',
    'library.list | done, a shared source | world | library list --source acme | 0 | {"sources":[{"source":"acme","kinds":[{"kind":"plugin","files":[{"name":"@acme/lint","summary":"Lint."}]}],"writable":false}]} | ',
    `sources.list | done, one followed | world | sources list | 0 | {"sources":[{"name":"acme","url":"${tools}","folder":"","commit":"c1"}]} | `,
    'sources.update | done | world | sources update acme | 0 | {"sources":[{"name":"acme","from":"c1","to":"c1","changed":[]}]} | ',
    'sources.update | library.not-followed | world | sources update nope | 2 |  | library.not-followed: nope',
    'sources.update | library.unreachable | ghost | sources update | 1 |  | library.unreachable: ghost: the repository could not be reached or signed in to',
    'sources.update | library.unkept | onFire | sources update | 1 |  | library.unkept: the disk is on fire',
    `sources.add | library.unreadable | gitless | sources add acme ${tools} | 1 |  | library.unreadable: acme`,
    'sources.update | library.unreadable | gitless | sources update | 1 |  | library.unreadable: ghost',
    'sources.remove | done | world | sources remove acme --yes | 0 | {"name":"acme","pointed":[],"machines":[]} | ',
    'sources.remove | library.not-followed | world | sources remove acme --yes | 2 |  | library.not-followed: acme',
    'sources.remove | library.unkept | onFire | sources remove acme --yes | 1 |  | library.unkept: acme: the disk is on fire',
    'library.list | library.unkept | onFire | library list | 1 |  | library.unkept: the disk is on fire',
    'library.show | library.unkept | onFire | library show @acme/lint | 1 |  | library.unkept: acme: the disk is on fire',
    'library.copy | library.unkept | onFire | library copy @acme/lint | 1 |  | library.unkept: acme: the disk is on fire',
    'library.validate | library.unkept | onFire | library validate @acme/lint | 1 |  | library.unkept: acme: the disk is on fire',
    'sources.open | done | world | sources open /work/fleet | 0 | {"name":"fleet","path":"/work/fleet","files":3,"faults":["machinefiles/torn.yaml: it is no YAML: 1:1: it is not YAML: did not find expected node content"]} | ',
    'sources.open | done, an empty folder of a name to mend | world | sources open /work/Plain_Notes | 0 | {"name":"plain-notes","path":"/work/Plain_Notes","files":0,"faults":[]} | ',
    'sources.open | done, called as he says | live | sources open /work/fleet --name fleet | 0 | {"name":"fleet","path":"/work/fleet","files":3,"faults":["machinefiles/torn.yaml: it is no YAML: 1:1: it is not YAML: did not find expected node content"]} | ',
    'sources.open | done, called otherwise than its files do | fresh | sources open /work/fleet --name tools | 0 | {"name":"tools","path":"/work/fleet","files":3,"faults":["machinefiles/torn.yaml: it is no YAML: 1:1: it is not YAML: did not find expected node content"],"expects":"fleet"} | ',
    'sources.open | library.taken, open already when the next free name is asked | live | sources open /work/fleet --free | 2 |  | library.taken: /work/fleet is open as fleet',
    'sources.open | library.bad-name, asked by name with the next free one | world | sources open /work/fleet --name Fleet --free | 2 |  | library.bad-name: Fleet',
    'sources.open | library.bad-name | world | sources open /work/fleet --name Fleet | 2 |  | library.bad-name: Fleet',
    'sources.open | library.reserved | world | sources open /work/fleet --name spwn | 2 |  | library.reserved: spwn',
    'sources.open | library.taken | live | sources open /work/fleet --name other | 2 |  | library.taken: /work/fleet is open as fleet',
    'sources.open | library.folder-foreign | world | sources open /work/theirs | 2 |  | library.folder-foreign: others can write /work/theirs',
    'sources.open | library.folder-refused | world | sources open /home | 2 |  | library.folder-refused: /home is your home itself',
    'sources.open | library.unreadable | world | sources open /work/none | 1 |  | library.unreadable: /work/none: no folder is there',
    'sources.open | library.unkept | onFire | sources open /work/fleet | 1 |  | library.unkept: the disk is on fire',
    `sources.add | library.taken, an address over a folder | live | sources add fleet ${tools} | 2 |  | library.taken: fleet`,
    'library.list | done, a folder | live | library list --source fleet | 0 | {"sources":[{"source":"fleet","kinds":[{"kind":"plugin","files":[{"name":"@fleet/fmt","summary":"Fmt."}]},{"kind":"machinefile","files":[{"name":"@fleet/dev","summary":"Dev."},{"name":"@fleet/torn","summary":"","faults":["it is no YAML: 1:1: it is not YAML: did not find expected node content"]}]}],"writable":true,"path":"/work/fleet"}]} | ',
    'library.list | library.folder-foreign | theirs | library list --source theirs | 2 |  | library.folder-foreign: theirs: others can write /work/theirs',
    String.raw`library.show | done, a folder | live | library show @fleet/fmt | 0 | {"name":"@fleet/fmt","source":"fleet","kind":"plugin","path":"/work/fleet/plugins/fmt.yaml","summary":"Fmt.","names":[],"touches":["@fleet/dev"],"usedBy":["@fleet/dev"],"unsure":["@fleet/torn"],"text":"kind: plugin\nsummary: Fmt.\n","sum":"1ad3c00f3aaae9e94fac79a615c1512727bbfa882361874e3d1a0dafdf5ce3f8"} | `,
    'library.show | library.folder-foreign | theirs | library show @theirs/fmt | 2 |  | library.folder-foreign: theirs: others can write /work/theirs',
    'library.new | done, in a folder | live | library new pack @fleet/tools | 0 | {"name":"@fleet/tools","path":"/work/fleet/packs/tools.yaml"} | ',
    'library.new | library.no-source | world | library new pack @nope/tools | 2 |  | library.no-source: nope',
    'library.new | done, from a text | change | library new machinefile @fleet/draft --text {"kind":"machinefile"} | 0 | {"name":"@fleet/draft","path":"/work/fleet/machinefiles/draft.yaml"} | ',
    'library.new | library.invalid | change | library new machinefile @fleet/other --text {"kind":"pack"} | 2 |  | library.invalid: @fleet/other: it says `kind: pack`, and a file of machinefiles says `kind: machinefile`',
    'library.new | library.meanwhile | change | library new machinefile @fleet/other --text {"kind":"machinefile"} --seen 6f5f | 2 |  | library.meanwhile: @fleet/other',
    'library.new | library.value-refused | picky | library new machinefile @fleet/draft --text {"kind":"machinefile"} | 2 |  | library.value-refused: @fleet/draft: size: no machine of this Mac is that small',
    'library.new | library.unreadable, an address with no copy | ghost | library new pack @ghost/tools | 1 |  | library.unreadable: ghost: file does not exist',
    'library.new | library.folder-foreign | theirs | library new pack @theirs/tools | 2 |  | library.folder-foreign: theirs: others can write /work/theirs',
    'library.new | library.unkept | onFire | library new pack @fleet/tools | 1 |  | library.unkept: fleet: the disk is on fire',
    'library.copy | done, into a folder | live | library copy @spwn/git @fleet/git | 0 | {"name":"@fleet/git","path":"/work/fleet/plugins/git.yaml"} | ',
    'library.copy | library.unreadable, onto an address with no copy | ghost | library copy @spwn/git @ghost/git | 1 |  | library.unreadable: ghost: file does not exist',
    'library.copy | library.folder-foreign | theirs | library copy @theirs/fmt | 2 |  | library.folder-foreign: theirs: others can write /work/theirs',
    'library.edit | done, in a folder | live | library edit @fleet/fmt | 0 | {"name":"@fleet/fmt","path":"/work/fleet/plugins/fmt.yaml"} | ',
    'library.edit | library.no-source | world | library edit @nope/fmt | 2 |  | library.no-source: nope',
    'library.edit | library.unreadable | some | library edit @gone/fmt | 1 |  | library.unreadable: gone: /work/none is not there',
    'library.edit | library.folder-foreign | theirs | library edit @theirs/fmt | 2 |  | library.folder-foreign: theirs: others can write /work/theirs',
    'library.edit | library.unkept | onFire | library edit @fleet/fmt | 1 |  | library.unkept: fleet: the disk is on fire',
    'library.validate | library.folder-foreign | theirs | library validate @theirs/fmt | 2 |  | library.folder-foreign: theirs: others can write /work/theirs',
    'sources.list | done, a folder that reads beside one that is not there | some | sources list | 0 | {"sources":[{"name":"fleet","path":"/work/fleet"},{"name":"gone","path":"/work/none","fault":"library.unreadable: gone: /work/none is not there"}]} | ',
    'sources.list | done, a folder of others | theirs | sources list | 0 | {"sources":[{"name":"theirs","path":"/work/theirs","fault":"library.folder-foreign: theirs: others can write /work/theirs"}]} | ',
    'sources.update | library.read-live | live | sources update fleet | 2 |  | library.read-live: fleet',
    'sources.update | done, folders alone | live | sources update | 0 | {"sources":[]} | ',
    'sources.remove | done, a folder a machine follows | live | sources remove fleet --yes | 0 | {"name":"fleet","pointed":[],"machines":["dev"]} | ',
    'library.list | library.folder-refused | closed | library list --source home | 2 |  | library.folder-refused: home: /home is your home itself',
    'library.show | library.folder-refused | closed | library show @home/fmt | 2 |  | library.folder-refused: home: /home is your home itself',
    'library.new | library.folder-refused | closed | library new pack @home/tools | 2 |  | library.folder-refused: home: /home is your home itself',
    'library.copy | library.folder-refused | closed | library copy @home/fmt | 2 |  | library.folder-refused: home: /home is your home itself',
    'library.edit | library.folder-refused | closed | library edit @home/fmt | 2 |  | library.folder-refused: home: /home is your home itself',
    'library.change | library.folder-refused | closed | library change @home/fmt --add @spwn/git | 2 |  | library.folder-refused: home: /home is your home itself',
    'library.validate | library.folder-refused | closed | library validate @home/fmt | 2 |  | library.folder-refused: home: /home is your home itself',
    'library.change | library.bad-name | change | library change Dev --add tools | 2 |  | library.bad-name: Dev',
    'library.change | library.not-yours | change | library change @spwn/git --add tools | 2 |  | library.not-yours: @spwn/git',
    'library.change | library.no-file | change | library change zed --add tools | 2 |  | library.no-file: zed',
    'library.change | library.no-source | change | library change @nope/zed --add tools | 2 |  | library.no-source: nope',
    'library.change | library.inherited | change | library change @fleet/web --add @spwn/git | 2 |  | library.inherited: @fleet/web takes its `plugins` from @fleet/base: change @fleet/base, or add --own',
    'library.change | library.through-pack | change | library change dev --drop @spwn/git | 2 |  | library.through-pack: @spwn/git comes from @spwn/agent-ready',
    `library.change | done | change | library change dev --add tools --drop @spwn/agent-ready | 0 | {"name":"dev","path":"/yours/machinefiles/dev.yaml","changed":true,"lines":[{"line":5,"was":"  - '@spwn/agent-ready' # the agents","is":"  - 'tools'"}],"files":["dev"],"machines":["three"],"notices":["Nothing is uninstalled: \`${program} machinefile apply --on <machine> --remove\` takes back what was dropped","These files cannot be read, and may name it too: torn"]} | `,
    `library.change | library.unreachable-piece | change | library change @fleet/base --add tools | 2 |  | library.unreachable-piece: tools: run \`${program} library copy tools @fleet/tools\` first`,
    'library.change | library.by-hand | change | library change @fleet/odd --add @fleet/lint | 2 |  | library.by-hand: /work/fleet/packs/odd.yaml:1: its keys are not written one a line',
    'library.change | library.meanwhile | busy | library change dev --add tools | 2 |  | library.meanwhile: dev kept changing',
    'library.change | library.value-refused | change | library change dev | 2 |  | library.value-refused: the change asks nothing: give --add, --drop, --image, --extends, --cpus, --memory or --disk',
    'library.change | library.invalid | change | library change torn --add @spwn/git | 2 |  | library.invalid: /yours/packs/torn.yaml: 1:1: it is not YAML: did not find expected node content',
    'library.change | library.folder-foreign | theirs | library change @theirs/fmt --add @spwn/git | 2 |  | library.folder-foreign: theirs: others can write /work/theirs',
    'library.change | library.unreadable | ghost | library change @ghost/fmt --add @spwn/git | 1 |  | library.unreadable: ghost: file does not exist',
    'library.change | library.unkept | onFire | library change @fleet/fmt --add @spwn/git | 1 |  | library.unkept: fleet: the disk is on fire',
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
        const asked = new Program({ calls: calls[world] ?? [], name: 'spwn' });
        const [gotExit, gotAnswer, gotRefusal] = await asked.told(background(), args.split(' '));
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
