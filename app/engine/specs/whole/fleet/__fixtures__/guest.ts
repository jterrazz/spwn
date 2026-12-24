import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

// value: what one run of a program of the guest answers: its status and what it printed.
type Ran = { readonly exit: number; readonly output: string };

// value: the state of an emulated guest, kept in one file between its runs: its system, what is on it, every run it
// answered, as root or as the user, and every run it had no answer for.
type State = {
    readonly held: string[];
    readonly ran: string[];
    readonly refused: string[];
    readonly system: 'linux' | 'macos';
};

// value: the folder a run starts in: the root of the guest, stricter than a guest of `tart exec`, which starts a
// command in its user's home (`pwd` in the guest, MF day M1), so a step that relies on where it starts is caught; or
// the user's home, once the guest's shell was asked to move there.
type Where = '/' | '~';

// value: the words the engine asks the guest's shell to run a command in the user's home with, as a setting's steps
// run (plan amendment 203 (b)); the guest answers the command after them from its home.
const atHome = 'h=$HOME; [ -n "$h" ] && [ -d "$h" ] && cd -- "$h" || exit 70; exec "$@"';

// value: whether a script moves to the home first: the words above, or those that choose a Git between the two.
function movesHome(script = ''): boolean {
    const [moves = ''] = atHome.split('; exec');
    return script === atHome || (script.startsWith(`${moves}\n`) && script.endsWith('exec "$git" "$@"'));
}

// value: whether a body is a script of bash alone, which Ubuntu's `sh`, dash, refuses before it runs a line of it:
// a test in `[[`, a function declared by its keyword, or an array.
function bashOnly(body: string): boolean {
    return /\[\[|\bfunction\s+[\w-]+|^\s*[\w]+=\(/mu.test(body);
}

// value: the folder the guest keeps the lists its plans read in, and how the script that refreshes them opens.
const archive = '/home/me/.cache/spwn-next/apt';
const refreshing = 'umask 077; export LC_ALL=C\n[ -n "$HOME" ]';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: the addresses whose installer is a script of bash, as its maker served it on 2026-12-07: Homebrew's starts
// `#!/bin/bash` and tests in `[[` (MF day M1, plan amendment 203).
const bashed = new Set(['https://brew.sh/install.sh']);

// value: what an address of the guest's network serves: a script that says which installer it is, written for bash
// where its maker writes it so.
function served(address: string): string {
    return bashed.has(address)
        ? `#!/bin/bash\nif [[ -n "$HOME" ]]; then echo the installer served at ${address}; fi\n`
        : `echo the installer served at ${address}\n`;
}

// value: the program each installer puts on the guest once it ran, by the address that served it: Homebrew's, the
// script mise's maker serves, which the store names, and Claude Code's, which the fleet names.
const installers = new Map([
    [served('https://brew.sh/install.sh'), 'brew'],
    [served('https://mise.run'), 'mise'],
    [served('https://claude.ai/install.sh'), 'claude'],
]);

// value: the program each written script puts on the guest once it ran, by the address of its maker's script it
// fetches: Bun's and uv's, which the store writes so their makers' scripts edit no startup file of the shell.
const written = new Map([
    ['https://astral.sh/uv/install.sh', 'uv'],
    ['https://bun.sh/install', 'bun'],
]);

// value: the program a script puts on the guest, by its served bytes, or by the address a written script fetches.
function installedBy(body: string): string | undefined {
    return (
        installers.get(body) ??
        [...written].find(([address]) => body.includes(`${address} `))?.[1]
    );
}

const done: Ran = { exit: 0, output: '' };

// value: what a manager answers of the names it is asked for, one or several in one read: the one package of each very
// name, at a version, as Homebrew prints them, and nothing it would replace for Node: Node's is a real one (2026-12-23), which plugins count from.
const managed: readonly (readonly [RegExp, (names: readonly string[]) => string])[] = [
    [/^env HOMEBREW_NO_AUTO_UPDATE=1 .*brew install --dry-run --formula (?<names>node)$/u, () => ''],
    [
        /^brew info --cask --json=v2 (?<names>\S+(?: \S+)*)$/u,
        (names) =>
            `{"formulae":[],"casks":[${names.map((name) => `{"token":"${name}","full_token":"${name}","tap":"homebrew/cask","version":"2.0"}`).join(',')}]}\n`,
    ],
    [
        /^brew info --formula --json=v2 (?<names>\S+(?: \S+)*)$/u,
        (names) =>
            `{"formulae":[${names.map((name) => `{"name":"${name}","full_name":"${name}","versions":{"stable":"${name === 'node' ? '26.3.1' : '1.0'}"}}`).join(',')}],"casks":[]}\n`,
    ],
];

// value: what a guest says it is when the engine asks its facts: a Linux names itself as Ubuntu 24.04 does.
const facts = 'uname -s; uname -m; cat /etc/os-release 2>/dev/null; sw_vers 2>/dev/null; true';
const ubuntu = 'Linux\naarch64\nID=ubuntu\nID_LIKE=debian\nVERSION_ID="24.04"\n';

// value: what every guest answers alike, by its words: its kernel, and what its managers hold.
function fixed(state: State): ReadonlyMap<string, Ran> {
    return new Map<string, Ran>([
        ['uname -s', { exit: 0, output: state.system === 'linux' ? 'Linux\n' : 'Darwin\n' }],
        ...(state.system === 'linux'
            ? [[`sh -c ${facts}`, { exit: 0, output: ubuntu }] as const]
            : []),
        ['apt-get update -qq', done],
        ['brew list --cask', done],
        ['brew list --formula', done],
    ]);
}

// value: what a write to a path from where the run started answers: in the root of the guest, which its user does not
// own, refused as mkdir and git say it; anywhere else, done.
function placed(where: Where, path: string, refusal: Ran): Ran {
    return path.startsWith('/') || where === '~' ? done : refusal;
}

// value: what mkdir answers of a folder it is asked to make with every folder on its way.
function mkdir(where: Where, argv: readonly string[]): Ran | undefined {
    const [program, flag, path = '', ...more] = argv;
    if (program !== 'mkdir' || flag !== '-p' || more.length > 0) {
        return undefined;
    }
    const first = path.split('/')[0] ?? path;
    return placed(where, path, {
        exit: 1,
        output: `mkdir: cannot create directory '${first}': Permission denied\n`,
    });
}

// value: what the shell answers of the file of the identity it writes from its input, named from where the run started.
function identity(where: Where, argv: readonly string[]): Ran | undefined {
    const [program, , line = '', , file = ''] = argv;
    return program === '/bin/sh' && line.includes('the identity did not come whole')
        ? placed(where, file, {
              exit: 1,
              output: `mktemp: failed to create file via template '${file}.XXXXXX'\n`,
          })
        : undefined;
}

// value: what git answers of a key it is asked to write in the global file of the home: written.
function git(argv: readonly string[]): Ran | undefined {
    const [program, verb, scope] = argv;
    return program === 'git' && verb === 'config' && scope === '--global' ? done : undefined;
}

// value: what `bun pm ls -g` prints of the global packages given, as Bun 1.4.4 printed it on a bench (2026-12-07).
function bunList(packages: readonly string[]): string {
    const head = `/home/admin/.bun/install/global node_modules (${String(packages.length)} installed)\n`;
    return `${head}${packages.map((one, at) => `${at === packages.length - 1 ? '└──' : '├──'} ${one}\n`).join('')}`;
}

// value: what Spwn's reads of Bun's folders answer: its list with the lock and the `package.json` beside it, no command
// taken by something else, and the folder of a copy, new at each install (`bun-copy`).
function bunFolders(state: State, body: string, named: readonly string[]): Ran {
    if (body.includes('echo "missing $p"')) {
        return done;
    }
    const listed = state.held.filter((one) => one.startsWith('bun:')).map((one) => one.slice(4));
    if (body.includes('taken/')) {
        return done;
    }
    if (!body.includes('==lock==')) {
        const [, copied = ''] = named;
        const version = listed.find((one) => one.startsWith(`${copied}@`))?.slice(copied.length + 1);
        const made = aptAt(state, 'bun-copy', copied).replace('.', '');
        return version === undefined
            ? { exit: 1, output: '' }
            : { exit: 0, output: `${version}\n${made}:1700000000.123456789\n` };
    }
    const names = listed.map((one) => [one.slice(0, one.lastIndexOf('@')), '*']);
    const file = `==file==\n${JSON.stringify({ dependencies: Object.fromEntries(names) })}\n`;
    const beside = listed.length === 0 ? '' : `==lock==\n==kept==\n${file}`;
    return { exit: 0, output: `${bunList(listed)}${beside}` };
}

// value: what Bun answers once it is on the guest: its version, its registry's one package of the name asked, at 1.0.0,
// an install, a removal, and the list of its global packages; with no Bun, a shell finds no program `bun`.
function bun(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, body = '', , ...named] = argv;
    const shell =
        (program === '/bin/sh' || program === 'sh') &&
        ((flag === '-c' && argv[3] === 'bun') || (flag === '-ec' && named[0] === 'bun'));
    if (program !== 'bun' && !shell) {
        return undefined;
    }
    if (!state.held.includes('bun')) {
        return { exit: 127, output: 'bun: command not found\n' };
    }
    if (shell) {
        return bunFolders(state, body, named);
    }
    const line = argv.join(' ');
    if (line === 'bun --version') {
        return { exit: 0, output: '1.4.5\n' };
    }
    if (line === 'bun pm ls -g') {
        const listed = state.held.filter((one) => one.startsWith('bun:'));
        return { exit: 0, output: bunList(listed.map((one) => one.slice(4))) };
    }
    const viewed = /^bun pm view (?<name>@?[^@\s]+)\S* --json$/u.exec(line)?.groups?.['name'];
    if (viewed !== undefined) {
        return { exit: 0, output: `{"name":"${viewed}","version":"1.0.0"}\n` };
    }
    return bunChanged(state, line);
}

// value: an install or a removal by Bun, and what the guest holds of it after.
function bunChanged(state: State, line: string): Ran | undefined {
    const asked = /^bun (?<verb>add|remove) -g (?<name>@?[^@\s]+)(?:@(?<version>\S+))?$/u.exec(
        line,
    )?.groups;
    if (asked === undefined) {
        return undefined;
    }
    const { name = '', verb, version = '1.0.0' } = asked;
    const at = state.held.findIndex((one) => one.startsWith(`bun:${name}@`));
    if (verb === 'add' && state.held[at] === `bun:${name}@${version}`) {
        return done;
    }
    if (at !== -1) {
        state.held.splice(at, 1);
    }
    if (verb === 'add') {
        state.held.push(`bun:${name}@${version}`);
        aptSet(state, 'bun-copy', name, String(state.ran.length));
    }
    return done;
}

// value: what uv answers once it is on the guest: its version, a tool it is asked to install or to remove, the list of
// its tools, with the folder of each when Spwn's script asks (`folders`), and the two files a copy of a tool is told by,
// new at each install (`uv-copy`); with no uv, a shell finds no program `uv`.
function uv(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, body = '', , way, copied = ''] = argv;
    const shell = program === '/bin/sh';
    const folders = shell && flag === '-c' && way === undefined && argv[3] === 'uv';
    const copy = shell && flag === '-ec' && way === 'uv' && body.includes('uv-receipt.toml');
    if (program !== 'uv' && !folders && !copy) {
        return undefined;
    }
    if (!state.held.includes('uv')) {
        return { exit: 127, output: 'uv: command not found\n' };
    }
    const tools = state.held.filter((one) => one.startsWith('uv:')).map((one) => one.slice(3));
    if (copy) {
        const version = tools.find((one) => one.startsWith(`${copied} v`))?.split(' v')[1];
        const made = `${aptAt(state, 'uv-copy', copied).replace('.', '')}:1700000000.123456789\n`;
        return version === undefined
            ? { exit: 1, output: '' }
            : { exit: 0, output: `${version}\n${made}${made}` };
    }
    const line = argv.slice(1).join(' ');
    if (folders || line === 'tool list') {
        const kept = folders ? tools.map((one) => `folder/${one.split(' ')[0] ?? ''}`) : [];
        return { exit: 0, output: [...tools, ...kept].map((one) => `${one}\n`).join('') };
    }
    return line === '--version' ? { exit: 0, output: 'uv 0.9.0\n' } : uvChanged(state, line);
}

// value: an install or a removal by uv, and what the guest holds of it after.
function uvChanged(state: State, line: string): Ran | undefined {
    const asked = /^tool (?<verb>install|uninstall) (?<name>[^\s=]+)(?:==(?<version>\S+))?$/u.exec(
        line,
    )?.groups;
    if (asked === undefined) {
        return undefined;
    }
    const { name = '', verb, version } = asked;
    const at = state.held.findIndex((one) => one.startsWith(`uv:${name} v`));
    if (verb === 'install' && state.held[at] === `uv:${name} v${version ?? ''}`) {
        return done;
    }
    if (at !== -1) {
        state.held.splice(at, 1);
    }
    if (verb === 'uninstall') {
        return at === -1 ? { exit: 2, output: '' } : done;
    }
    state.held.push(`uv:${name} v${version ?? ''}`);
    aptSet(state, 'uv-copy', name, String(state.ran.length));
    return done;
}

// value: what Spwn's read of mise prints, as mise 2026.12.5 printed it on a bench (2026-12-14): Spwn's own file of
// mise, which pins each tool held as `mise:<tool>@<version>` at the last version asked, a line, then what `mise ls
// --json` prints of those versions, each installed, the one the file pins active and read from that file.
function miseRead(state: State): string {
    const pins = new Map<string, string>();
    for (const one of state.held) {
        const read = /^mise:(?<tool>.+)@(?<version>[^@]+)$/u.exec(one)?.groups;
        if (read?.tool !== undefined && read.version !== undefined) {
            pins.set(read.tool, read.version);
        }
    }
    const file = '/Users/admin/.config/mise/conf.d/spwn.toml';
    const listed = Object.fromEntries(
        [...pins].map(([tool, version]) => [
            tool,
            [
                {
                    version,
                    requested_version: version,
                    source: { type: 'mise.toml', path: file },
                    installed: true,
                    active: true,
                },
            ],
        ]),
    );
    const written = [...pins].map(([tool, version]) => `${tool} = "${version}"\n`).join('');
    return `${pins.size === 0 ? '' : `[tools]\n${written}`}%% mise ls --json\n${JSON.stringify(listed)}\n`;
}

// value: the versions mise resolves Node to, as on a bench (2026-12-23).
const resolved = new Map([
    ['node', '26.15.1'],
    ['node@22', '22.24.0'],
]);

// value: what mise answers once it is on the guest, every read asked from the root: its version, the version it
// resolves a tool to (`resolved`, else 1.0.0); with no mise, a shell finds no program
// `mise`.
function mise(state: State, argv: readonly string[]): Ran | undefined {
    if (argv[0] !== 'mise') {
        return undefined;
    }
    if (!state.held.includes('mise')) {
        return { exit: 127, output: 'mise: command not found\n' };
    }
    const line = argv.slice(1).join(' ');
    if (line === '--version') {
        return { exit: 0, output: '2026.12.5 macos-arm64 (2026-12-05)\n' };
    }
    const spec = /^-C \/ latest (?<spec>\S+)$/u.exec(line)?.groups?.spec;
    return spec === undefined
        ? undefined
        : { exit: 0, output: `${resolved.get(spec) ?? '1.0.0'}\n` };
}

// value: where the shells of the guest, Spwn's and the account's own, find a program: nowhere, but for the Node mise put
// there.
function found(state: State, argv: readonly string[]): Ran | undefined {
    if (argv[2]?.includes('echo "%% found"') !== true) {
        return undefined;
    }
    const node = state.held.findLast((one) => one.startsWith('mise:node@'));
    const version = node?.slice('mise:node@'.length);
    const copy =
        version === undefined || argv.at(-1) !== 'node'
            ? ''
            : `/home/me/.local/bin/node\nv${version}\n`;
    return { exit: 0, output: `%% found\n${copy}%% end\n`.repeat(2) };
}

// value: what Spwn's shells of mise answer: its read of its own file and of what mise holds prints them; its step that
// asks mise to install a tool into its own file holds the tool at the version asked; with no mise on the guest, the
// shell finds no program `mise`. Its look at the links of mise's commands finds each in its place and no name taken, the
// account's own shell looks where they are, and the folder of a tool held is one that never changes.
function miseUse(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, body = '', , asked = ''] = argv;
    if (flag === '-ec' && asked === 'mise' && body.includes('dir=$(mise -C / where ')) {
        const held = state.held.findLast((one) => one.startsWith(`mise:${argv[5] ?? ''}@`));
        const version = held?.slice(held.lastIndexOf('@') + 1) ?? '';
        return held === undefined ? { exit: 1, output: '' } : { exit: 0, output: `${version}\n7:7.000000000\n` };
    }
    const shell = (program === '/bin/sh' || program === 'sh') && flag === '-c';
    const reads = shell && [3, 4].includes(argv.length) && body.endsWith(' exec mise -C / ls --json');
    const uses =
        shell && argv.length === 5 && body.includes(' use --path "$d/conf.d/spwn.toml" "$1" || exit $?');
    const looks = ['s=$(mise -C / doctor --json ', 'u=$(/usr/bin/id -un)\ns=$(/usr/bin/dscl '];
    if (shell && looks.some((one) => body.startsWith(one))) {
        return done;
    }
    if (!reads && !uses) {
        return undefined;
    }
    if (!state.held.includes('mise')) {
        return { exit: 127, output: 'sh: mise: command not found\n' };
    }
    if (reads) {
        return { exit: 0, output: miseRead(state) };
    }
    state.held.push(`mise:${asked}`);
    return done;
}

// value: the version a name is held at under a mark of the state, `<mark>:<name>@<version>`: `apt-archive` what the
// archive names now, `apt-at` what the guest holds; 1.0 when the state says none.
function aptAt(state: State, mark: string, name: string): string {
    const said = state.held.find((one) => one.startsWith(`${mark}:${name}@`));
    return said?.slice(`${mark}:${name}@`.length) ?? '1.0';
}

// value: a name set at a version under a mark, none kept at 1.0, as a fresh guest holds every name.
function aptSet(state: State, mark: string, name: string, version: string): void {
    const at = state.held.findIndex((one) => one.startsWith(`${mark}:${name}@`));
    if (at !== -1) {
        state.held.splice(at, 1);
    }
    if (version !== '1.0') {
        state.held.push(`${mark}:${name}@${version}`);
    }
}

// value: what apt answers a removal of packages: its simulation names each one held, and the removal takes them.
function aptRemoved(state: State, argv: readonly string[]): Ran | undefined {
    const asked = /^apt-get (?<simulated>-s )?remove (?:-\S+ )*(?<names>\S+(?: \S+)*)$/u.exec(
        argv.join(' '),
    )?.groups;
    if (asked === undefined) {
        return undefined;
    }
    const names = (asked.names ?? '').split(' ').filter((name) => state.held.includes(`apt:${name}`));
    if (asked.simulated === undefined) {
        for (const name of names) {
            state.held.splice(state.held.indexOf(`apt:${name}`), 1);
        }
    }
    const said = names.map((name) => `Remv ${name} [${aptAt(state, 'apt-at', name)}]\n`);
    return { exit: 0, output: said.join('') };
}

// value: what apt, its archive and dpkg answer. A simulation says each package it would unpack. An install says each package it unpacks, and none it holds already at
// that version; each unpacked copy is a new file of dpkg's, told by the run that wrote it (`apt-copy`).
function apt(state: State, argv: readonly string[]): Ran | undefined {
    const [program, ...args] = argv;
    const line = argv.join(' ');
    const shown = /^apt-cache (?:-o \S+ -o \S+ )?show --no-all-versions (?<names>\S+(?: \S+)*)$/u
        .exec(line)
        ?.groups?.names?.split(' ');
    if (shown !== undefined) {
        return {
            exit: 0,
            output: shown
                .map((name) => `Package: ${name}\nVersion: ${aptAt(state, 'apt-archive', name)}\n\n`)
                .join(''),
        };
    }
    if (/^apt-get (?:-o \S+ )*-V --print-uris install /u.test(line)) {
        const words = args.slice(args.indexOf('install') + 1).filter((one) => !one.startsWith('-'));
        const upgraded = ['The following packages will be upgraded:\n'];
        const fresh = ['The following NEW packages will be installed:\n'];
        for (const one of words) {
            const [name = one, version = '1.0'] = one.split('=');
            const at = aptAt(state, 'apt-at', name);
            if (!state.held.includes(`apt:${name}`)) {
                fresh.push(`   ${name} (${version})\n`);
            } else if (at !== version) {
                upgraded.push(`   ${name} (${at} => ${version})\n`);
            }
        }
        const told = [fresh, upgraded].filter((lines) => lines.length > 1).flat();
        return { exit: 0, output: told.join('') };
    }
    if (program === 'apt-get' && args[0] === 'install') {
        const unpacked: string[] = [];
        for (const one of args.slice(1).filter((word) => !word.startsWith('-'))) {
            const [name = one, version = '1.0'] = one.split('=');
            const before = state.held.includes(`apt:${name}`)
                ? aptAt(state, 'apt-at', name)
                : undefined;
            if (before === version) {
                continue;
            }
            if (before === undefined) {
                state.held.push(`apt:${name}`);
            }
            aptSet(state, 'apt-at', name, version);
            aptSet(state, 'apt-copy', name, String(state.ran.length));
            unpacked.push(`Unpacking ${name} (${version})${before === undefined ? '' : ` over (${before})`} ...\n`);
        }
        return { exit: 0, output: unpacked.join('') };
    }
    const [flag, body = '', , way, copied = ''] = args;
    if (program === '/bin/sh' && flag === '-ec' && way === 'apt' && body.includes('dpkg-query -W')) {
        return state.held.includes(`apt:${copied}`)
            ? {
                  exit: 0,
                  output: `${aptAt(state, 'apt-at', copied)}\n${aptAt(state, 'apt-copy', copied).replace('.', '')}:1700000000.123456789\n`,
              }
            : { exit: 1, output: '' };
    }
    if (program === 'dpkg-query' && args[0] === '--show' && args[1] === format.replace('Version', 'Package}\\t${Status')) {
        const output = [...state.held]
            .filter((one) => one.startsWith('apt:'))
            .map((one) => `${one.slice(4)}\tinstall ok installed\n`)
            .join('');
        return { exit: 0, output };
    }
    if (program === 'dpkg-query' && args[0] === '--show' && args[1] === format) {
        return state.held.includes(`apt:${args[2] ?? ''}`)
            ? { exit: 0, output: `${aptAt(state, 'apt-at', args[2] ?? '')}\n` }
            : { exit: 1, output: '' };
    }
    return undefined;
}

// value: the address curl reads on its input, as the engine hands it.
function addressRead(): string {
    return /^url = "(?<at>.*)"$/mu.exec(readFileSync(0, 'utf8'))?.groups?.at ?? '';
}

// value: the text a step reads on its input, without the line that ends it.
function textRead(): string {
    return readFileSync(0, 'utf8').replace(/\nspwn-end$/u, '');
}

// value: what a script answers: fetched from an address, the installer it serves; run, it ends well, and an installer
// puts its program on the guest. Ubuntu's `sh` is dash, which refuses a script of bash alone before it runs a line of
// it, as it refused Claude Code's installer on MF day M1 (exit 2); a Mac's `sh` is bash.
function script(state: State, argv: readonly string[]): Ran | undefined {
    const [named, ...args] = argv;
    const program = named?.replace(/^\/bin\//u, '');
    if (program === 'curl' && args.length === 14 && args[3] === '=https' && args[5] === '=https') {
        return { exit: 0, output: served(addressRead()) };
    }
    if ((program === 'sh' || program === 'bash') && args[0] === '-c' && args.length === 2) {
        const body = args[1]?.startsWith('set -- "$(/bin/cat)"') === true ? textRead() : (args[1] ?? '');
        if (program === 'sh' && state.system === 'linux' && bashOnly(body)) {
            return { exit: 2, output: 'sh: 2: Syntax error: "(" unexpected (expecting "then")\n' };
        }
        const installer = installedBy(body);
        if (installer !== undefined) {
            state.held.push(installer);
        }
        return done;
    }
    return undefined;
}

// value: what root answers of the four runs a start on a Mac makes to place its device key in the guest's admin
// account: each is done, and the guest holds the key after.
function placing(state: State, argv: readonly string[]): Ran | undefined {
    const [program = '', ...args] = argv;
    const placed = ['/bin/chmod', '/bin/chown', '/bin/mkdir', '/bin/sh', '/usr/sbin/chown'].includes(
        program,
    );
    if (!placed || !args.some((one) => one.includes('/admin/.ssh'))) {
        return undefined;
    }
    state.held.push('key');
    return done;
}

// value: the paths from the root the files of a plugin ask for that a fresh guest holds: a Mac its zsh and its fonts, as
// macOS ships them, and Homebrew, as the image of the emulated guest does; a Linux its apt.
const shipped: Readonly<Record<State['system'], ReadonlySet<string>>> = {
    linux: new Set(['/usr/bin/apt-get']),
    macos: new Set(['/bin/zsh', '/System/Library/Fonts', '/opt/homebrew/bin/brew']),
};

// value: what a fresh guest answers of a path: there when it ships it, and none a script creates before it ever ran.
function created(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, probe = ''] = argv;
    if (program === 'test' && (flag === '-e' || flag === '-x')) {
        return { exit: shipped[state.system].has(probe) ? 0 : 1, output: '' };
    }
    if (program === '/bin/sh' && flag === '-c' && probe === 'test -e "$1"') {
        return { exit: shipped[state.system].has(argv[4] ?? '') ? 0 : 1, output: '' };
    }
    const reads =
        (program === 'sh' || program === '/bin/sh') &&
        flag === '-c' &&
        probe === 'test -e "$HOME/$1"';
    return reads ? { exit: 1, output: '' } : undefined;
}

// value: what the shell answers when asked for a program: its path or an exit of one, or, where a word is asked for in
// its absence, that word. A program is there when the guest holds it or ships it.
function sought(state: State, argv: readonly string[]): Ran | undefined {
    const [program, flag, line, , name = ''] = argv;
    if (
        (program !== 'sh' && program !== '/bin/sh') ||
        flag !== '-c' ||
        (line !== 'command -v "$1"' &&
            line !== 'command -v "$1" >/dev/null 2>&1 || echo absent')
    ) {
        return undefined;
    }
    const ships = shipped[state.system];
    const there =
        state.held.includes(name) || ships.has(name) || ships.has(`/opt/homebrew/bin/${name}`);
    if (line === 'command -v "$1"') {
        return there ? { exit: 0, output: `/usr/bin/${name}\n` } : { exit: 1, output: '' };
    }
    return { exit: 0, output: there ? '' : 'absent\n' };
}


// value: the prefix of each path of the home that Spwn placed something in, among what the guest holds.
const homeKept = 'home:';


// value: what the guest's home holds of what Spwn placed there, each path as `home:<path>` followed by its text.
function textOf(held: readonly string[], path: string): string | undefined {
    const found = held.find((one) => one.startsWith(`${homeKept}${path}\n`));
    return found?.slice(homeKept.length + path.length + 1);
}


// value: what the guest's home holds of what Spwn placed there at the paths a path with a `*` names.
function globbed(held: readonly string[], path: string): readonly string[] {
    const [head = '', tail = ''] = path.split('*');
    return held
        .filter((one) => one.startsWith(homeKept))
        .map((one) => one.slice(homeKept.length, one.indexOf('\n')))
        .filter((one) => one.startsWith(head) && one.endsWith(tail) && !one.slice(head.length, one.length - tail.length).includes('/'));
}

// invariant: the guest's home answers the one read of agents' skills and MCP servers with what Spwn placed there, each
// other path as absent, and `git` on its PATH, as an Ubuntu image holds it; a skill placed keeps its mark; a server
// written answers as done and keeps nothing.
function agentHome(held: string[], argv: readonly string[]): Ran | undefined {
    const [program, flag, line = '', , ...args] = argv;
    if ((program !== 'sh' && program !== '/bin/sh') || flag !== '-c') {
        return undefined;
    }
    if (line.includes('==spwn-home==')) {
        const parts = args.flatMap((path) => {
            if (path.includes('*')) {
                return globbed(held, path).map((one) => {
                    const stood = one.endsWith('/.spwn-skill') ? `\n==spwn-home== ${dirname(one)} same\n` : '';
                    return `\n==spwn-home== ${one} file\n${textOf(held, one) ?? ''}${stood}`;
                });
            }
            const text = textOf(held, path);
            return [
                text === undefined
                    ? `\n==spwn-home== ${path} none\n`
                    : `\n==spwn-home== ${path} file\n${text}`,
            ];
        });
        return { exit: 0, output: `${parts.join('')}\n==spwn-home== git file\n` };
    }
    if (line.includes(' init -q --template=')) {
        const [url = '', commit = '', path = '', , place = '', plugin = '', sum = ''] = args;
        held.push(`${homeKept}${place}/.spwn-skill\n${url} ${path} ${commit} ${plugin} ${sum}\n`);
        return { exit: 0, output: '' };
    }
    return line.includes('asking ') || line.includes('awk -v b=') ? { exit: 0, output: '' } : undefined;
}

// value: the guest's home with what it held at a path replaced by the text given, or forgotten when none is.
function homeSet(held: string[], path: string, text?: string): void {
    const at = held.findIndex((one) => one.startsWith(`${homeKept}${path}\n`));
    if (at !== -1) {
        held.splice(at, 1);
    }
    if (text !== undefined) {
        held.push(`${homeKept}${path}\n${text}`);
    }
}

// value: a text with no lines between two markers, the markers themselves gone too.
function unblocked(text: string, begin: string, end: string): string {
    const [from, to] = [text.indexOf(`${begin}\n`), text.indexOf(`${end}\n`)];
    return from === -1 || to < from ? text : text.slice(0, from) + text.slice(to + end.length + 1);
}

// value: the guest's home once a plugin's block is kept at the end of a file of its owner, or taken back from it.
function blockHome(held: string[], line: string, args: readonly string[]): void {
    const [rel = '', begin = '', end = ''] = args;
    const rest = unblocked(textOf(held, rel) ?? '', begin, end);
    if (line.startsWith('act=file-block\n')) {
        const [body = '', , , mark = '', plugin = '', sum = ''] = args.slice(3);
        const holds = createHash('sha256').update(`${body}\n`).digest('hex');
        homeSet(held, rel, `${rest}${begin}\n${body}\n${end}\n`);
        homeSet(held, mark, `${plugin} ${sum} ${holds} block ${rel}\n`);
    }
    if (line.startsWith('act=file-unblock\n')) {
        homeSet(held, rel, rest === '' ? undefined : rest);
        homeSet(held, args[3] ?? '');
    }
}

// invariant: the guest's home keeps a whole file a plugin placed and its block in a file of its owner, each with its mark,
// and forgets both once taken back.
function fileHome(held: string[], argv: readonly string[]): Ran | undefined {
    const [program, flag, line = '', , ...args] = argv;
    if ((program !== 'sh' && program !== '/bin/sh') || flag !== '-c' || !line.startsWith('act=file-')) {
        return undefined;
    }
    const [rel = '', mark = ''] = args;
    if (line.startsWith('act=file-place\n')) {
        const [, said = '', ...text] = textRead().split('\n');
        homeSet(held, rel, text.join('\n'));
        homeSet(held, mark, `${said}\n`);
    }
    if (line.startsWith('act=file-unplace\n')) {
        homeSet(held, rel);
        homeSet(held, mark);
    }
    blockHome(held, line, args);
    return { exit: 0, output: '' };
}


// value: the probes a plan asks in one run of the shell, each answered as it is asked alone; one with no answer alone is
// written down as refused. A path from the root is there when the system ships it (`shipped`), so a Linux guest holds no
// folder of a Mac's own system.
function together(state: State, where: Where, argv: readonly string[]): Ran | undefined {
    const [, flag, line = '', , ...looked] = argv;
    if (flag !== '-c' || !line.startsWith('while [ "$#" -gt 1 ]; do\n')) {
        return undefined;
    }
    const exits: number[] = [];
    for (let at = 0; at + 1 < looked.length; at += 2) {
        const [kind, name = ''] = looked.slice(at);
        if (kind === 'path') {
            exits.push(shipped[state.system].has(name) ? 0 : 1);
            continue;
        }
        const alone = kind === 'home' ? 'test -e "$HOME/$1"' : 'command -v "$1"';
        const words = ['/bin/sh', '-c', alone, 'sh', name];
        const ran = answered(state, where, words);
        if (ran === undefined) {
            state.refused.push(words.join(' '));
        }
        exits.push(ran?.exit ?? 127);
    }
    return { exit: 0, output: exits.map((exit) => `${String(exit)}\n`).join('') };
}

// value: the command of Bun that Spwn's step runs in a shell, which then puts or takes back the links of its commands.
function ofBun(argv: readonly string[]): readonly string[] {
    const [program, , body = '', , asked = ''] = argv;
    const verb = /^bun (?<verb>add|remove) -g "\$1" \|\| exit \$\?$/mu.exec(body)?.groups?.verb;
    return (program === '/bin/sh' || program === 'sh') && argv.length === 5 && verb !== undefined
        ? ['bun', verb, '-g', asked]
        : argv;
}

// value: how `env` asks a read, and an install as root, for messages in English.
const inEnglish = ['env LC_ALL=C ', 'env LANGUAGE=C '];

// value: the programs asked for by their whole path, each known here by its name.
const whole = new Set([
    '/usr/bin/apt-cache',
    '/usr/bin/apt-get',
    '/usr/bin/apt-mark',
    '/usr/bin/dpkg-query',
    '/usr/bin/env',
]);

function byName([program = '', ...args]: readonly string[]): readonly string[] {
    return [whole.has(program) ? program.slice('/usr/bin/'.length) : program, ...args];
}

// value: the words `env` runs once it has read its own.
function unlocated(argv: readonly string[]): readonly string[] {
    const named = byName(argv);
    const line = named.join(' ');
    const said = inEnglish.find((one) => line.startsWith(one));
    return said === undefined ? named : byName(named.slice(said.split(' ').length - 1));
}

// value: what stands for each thing Spwn puts beside a tool, by the word its shell is named by: what is held once it is
// there, and the tool it follows.
const beside = new Map([
    ['bun-link', { mark: 'home:.local/bin/bun', tool: 'bun' }],
    ['rust-toolchain', { mark: 'home:.rustup', tool: 'apt:rustup' }],
]);

// value: how Bun's link and Rust's toolchain stand, and the steps that put each there and take it back, which change
// nothing where the real words would not.
function besides(state: State, argv: readonly string[]): Ran | undefined {
    const [, , body = '', named = ''] = argv;
    const one = beside.get(named);
    if (one === undefined || argv.length !== 4) {
        return undefined;
    }
    const at = state.held.indexOf(one.mark);
    const lacks = at === -1 && state.held.includes(one.tool);
    if (body.endsWith('echo "$s"')) {
        const absent = lacks ? 'lacks' : 'soon';
        return { exit: 0, output: `${at === -1 ? absent : 'placed'}\n` };
    }
    const puts = body.includes('[ "$s" = lacks ] || exit 0');
    if (puts && lacks) {
        state.held.push(one.mark);
    } else if (!puts && at !== -1) {
        state.held.splice(at, 1);
    }
    return done;
}

function answered(state: State, where: Where, argv: readonly string[]): Ran | undefined {
    const probes = together(state, where, argv);
    if (probes !== undefined) {
        return probes;
    }
    const line = argv.join(' ');
    const told =
        (argv[2]?.startsWith(refreshing) === true
            ? { exit: 0, output: `${archive}\n` }
            : undefined) ??
        fixed(state).get(line) ??
        besides(state, argv) ??
        bun(state, argv) ??
        uv(state, argv) ??
        mise(state, argv) ??
        miseUse(state, argv) ??
        found(state, argv) ??
        aptRemoved(state, argv) ??
        apt(state, argv) ??
        mkdir(where, argv) ??
        identity(where, argv) ??
        git(argv) ??
        fileHome(state.held, argv) ??
        agentHome(state.held, argv) ??
        created(state, argv) ??
        sought(state, argv);
    if (told !== undefined) {
        return told;
    }
    const ran = script(state, argv);
    if (ran !== undefined) {
        return ran;
    }
    for (const [asked, answer] of managed) {
        const names = asked.exec(line)?.groups?.names?.split(' ');
        if (names !== undefined) {
            return { exit: 0, output: answer(names) };
        }
    }
    return undefined;
}

// invariant: a program of the emulated guest answers from the state the run before it left, and writes the state it
// leaves; a run as root comes through `sudo -n --`. Every run starts in the root of the guest, where no step may rely
// on starting, unless the guest's shell is asked to move to the user's home first (`atHome`), written down `home:`. A run it
// has no answer for is written down as refused and answers as a program the guest lacks, so the proof sees every run
// the engine asked that no fresh guest would answer so.
//
// invariant: the runs a plan asks at once take the state one after the other, so none is lost.
const [kept = '', program = '', ...args] = process.argv.slice(2);
const lock = `${kept}.lock`;
for (let tries = 0; ; tries += 1) {
    try {
        mkdirSync(lock);
        break;
    } catch (error) {
        if (tries > 2000) {
            throw error;
        }
        Bun.sleepSync(5);
    }
}
const state = JSON.parse(readFileSync(kept, 'utf8')) as State;
const root = program === 'sudo' && args[0] === '-n' && args[1] === '--';
const asked = root ? args.slice(2) : [program, ...args];
const homed =
    (asked[0] === 'sh' || asked[0] === '/bin/sh') &&
    asked[1] === '-c' &&
    movesHome(asked[2]) &&
    asked[3] === 'sh';
const argv = ofBun(homed ? asked.slice(4) : asked);
const where: Where = homed ? '~' : '/';
const words = argv.join(' ');
state.ran.push(`${root ? 'root: ' : ''}${homed ? 'home: ' : ''}${words}`);
const ran = (root ? placing(state, argv) : undefined) ?? answered(state, where, unlocated(argv));
if (ran === undefined) {
    state.refused.push(words);
}
writeFileSync(kept, JSON.stringify(state));
rmdirSync(lock);
process.stdout.write(ran?.output ?? '');
process.exit(ran?.exit ?? 127);
