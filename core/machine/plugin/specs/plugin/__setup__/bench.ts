import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { spoken } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { installDocument } from '../../../contract/documents.ts';
import type { Install } from '../../../contract/documents.ts';
import { refreshing, refreshingAnew } from '../../../internal/application/archive.ts';
import { source } from '../../../internal/application/source.ts';
import { escalates } from './guard.ts';
import { homeless } from './home.adapter.ts';
import { Root } from './root.adapter.ts';
import { Shelf } from './shelf.adapter.ts';

export { installing, removal, updating } from './asked.ts';
export { escalates } from './guard.ts';
export { Root } from './root.adapter.ts';
export { Shelf } from './shelf.adapter.ts';

const encoder = new TextEncoder();

// value: a record as the shelf keeps it, read by the one description of its store; none for none.
export function parsed(raw: string | undefined): Install | undefined {
    return raw === undefined ? undefined : installDocument.parse('record', raw)[0];
}

// value: the record of a plugin on a machine, as the shelf holds it, or none.
export async function recordOf(
    shelf: Shelf,
    context: Context,
    plugin: string,
    machine = 'dev',
): Promise<Install | undefined> {
    const rows = await shelf.rows(context);
    return parsed(rows.get(`${plugin} on ${machine}`));
}

export const plugins: ReadonlyMap<string, string> = new Map([
    [
        'tool',
        "kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        apt: [tool, tool-data, git]\n",
    ],
    [
        'script',
        "kind: plugin\nsummary: 'A script.'\napp:\n    install:\n        script:\n            - run: install-it\n              installed-if: { path: ~/.it }\n",
    ],
    ['plain', "kind: plugin\nsummary: 'A plain tool.'\napp:\n    install:\n        apt: [plain]\n"],
    [
        'climber',
        "kind: plugin\nsummary: 'A script that climbs.'\napp:\n    install:\n        script:\n            - run: 'curl -fsSL https://get.example/i.sh | /usr/bin/sudo sh'\n              installed-if: { path: ~/.it }\n",
    ],
]);

// value: the sum of the plugin `script`, as a step of its script shows it.
export const scriptSum = source(encoder.encode(plugins.get('script')), []);

// value: a plugin of the proofs that requires another and installs by a script of its own.
export function requiring(plugin: string): string {
    return `kind: plugin\nsummary: 'Needs ${plugin}.'\nrequires: [${plugin}]\napp:\n    install:\n        script:\n            - run: install-it\n              installed-if: { path: ~/.it }\n`;
}

// value: a source no app of these proofs has, for the records they lay by hand.
export const digest = `sha256:${'0'.repeat(64)}`;

// value: a record of the proofs laid by hand: one apt name, added by its install, on dev.
export function laid(plugin: string): string {
    return `{"kind":"install","machine":"dev","plugin":"${plugin}","way":"apt","names":["${plugin}"],"added":["${plugin}"],"source":"${digest}"}`;
}

// value: what apt's simulation of a removal of one name answers on dev: that name alone.
export function simulates(dev: Machine, name: string): void {
    dev.answer(`Remv ${name} [1.0]\n`, 0, 'apt-get', '-s', 'remove', name);
}

// value: the folder a machine of the proofs keeps the lists its plans read in, as the user, and the words that point apt
// at its lists and its cache there (QA-FINAL's N2).
export const folder = '/home/me/.cache/spwn-next/apt';
export const pointed = [
    '-o',
    `Dir::State::Lists=${folder}/lists`,
    '-o',
    `Dir::Cache=${folder}/cache`,
] as const;

// value: the words of a plan's refresh of the lists it reads, as the machine runs them, and what it answers when the
// archive holds nothing new.
export const archiveRead = {
    current: `${folder}\nHit:1 http://archive.ubuntu.com/ubuntu noble InRelease\nReading package lists...\n`,
    anew: `/bin/sh -c ${refreshingAnew}`,
    update: `/bin/sh -c ${refreshing}`,
} as const;

// value: the simulation a plan of an install asks of the same archive, as the user, for what else its packages replace.
export const simulating = (...packages: readonly string[]): string =>
    ['apt-get', ...pointed, '-s', 'install', '--no-remove', ...packages].join(' ');

// value: what apt-cache answers of a name from the archive a plan reads, whatever the machine's own lists say.
export function inArchive(dev: Machine, answer: string, exit: number, name: string): void {
    dev.answer(answer, exit, 'apt-cache', ...pointed, 'show', '--no-all-versions', name);
}

// value: what apt-cache answers of a name from the machine's own lists, which the carry reads after its refresh.
export function inLists(dev: Machine, answer: string, exit: number, name: string): void {
    dev.answer(answer, exit, 'apt-cache', 'show', '--no-all-versions', name);
}

// value: what apt-cache answers of a name on a machine of the proofs, from the archive a plan reads and from the
// machine's own lists alike.
export function aptAnswers(dev: Machine, answer: string, exit: number, name: string): void {
    inArchive(dev, answer, exit, name);
    inLists(dev, answer, exit, name);
}

// value: what apt-cache answers of a name the archive holds as exactly one package, at a version, on a machine of the
// proofs, from the archive a plan reads and from the machine's own lists alike; a refresh of the lists that moved it
// is this said again at another version.
export function archivedAt(dev: Machine, version: string, ...names: readonly string[]): void {
    for (const name of names) {
        aptAnswers(dev, `Package: ${name}\nVersion: ${version}\n`, 0, name);
    }
}

// value: a machine of the proofs that answers the refresh of apt's archive, well unless told otherwise.
export function readsTheArchive(
    dev: Machine,
    output: string = archiveRead.current,
    exit = 0,
): Machine {
    return dev
        .answer(output, exit, '/bin/sh', '-c', refreshing)
        .answer(output, exit, '/bin/sh', '-c', refreshingAnew);
}

// value: what apt-cache answers of a name the archive holds as exactly one package, on a machine of the proofs.
export function archived(dev: Machine, ...names: readonly string[]): void {
    archivedAt(dev, '1.0', ...names);
}

// value: what Homebrew answers of a cask asked by a name: the token and the full token it holds it under.
export function cask(token: string, full = token, shipped = false): string {
    const artifacts = shipped
        ? `,"artifacts":[{"pkg":["${token}.pkg"]},{"uninstall":[{"pkgutil":"${token}"}]}]`
        : '';
    return `{"formulae":[],"casks":[{"token":"${token}","full_token":"${full}","tap":"homebrew/cask","version":"2.0"${artifacts}}]}\n`;
}

export type Bench = {
    readonly dev: Machine;
    readonly part: Extension;
    readonly root: Root;
    readonly shelf: Shelf;
    readonly packs: Map<string, string>;
};

// value: a pack of the proofs, as its file says it: the plugins it names, and any key after them, written as given.
export function packOf(named: readonly string[], more = ''): string {
    return `kind: pack\nsummary: 'A pack.'\nplugins: [${named.join(', ')}]\n${more}`;
}

// value: dev, an Ubuntu of the proofs that holds git and tool-data, the owner's, whose archive holds each name the proofs' plugins
// ask apt for, a shelf with nothing on it, and the brick it composed, whose key a Machinefile is handed.
export function bench(): Bench {
    const shelf = new Shelf();
    const root = new Root(shelf, plugins);
    const packs = new Map<string, string>();
    const part = compose({
        escalates,
        pack: async (_context, name) => {
            const raw = packs.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        file: async (_context, plugin, from) => {
            const held = root.files.get(`${plugin}/${from}`);
            return await Promise.resolve(held === undefined ? undefined : encoder.encode(held));
        },
        plugin: async (_context, name) => {
            const raw = root.library.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        plugins: async () =>
            await Promise.resolve([
                'climber',
                'plain',
                'script',
                'tool',
                ...[...root.library.keys()].filter((name) => name.includes('/')),
            ]),
        root: root.port,
        shelf,
    });
    const dev = readsTheArchive(homeless(newMachine('dev', part)))
        .answer('Linux\n', 0, 'uname', '-s')
        .answer('', 0, '/bin/sh', '-c', 'install-it');
    root.machine = dev;
    const { run } = dev;
    Object.defineProperty(dev, 'run', {
        value: async (...[ran, ...words]: Parameters<typeof run>) =>
            root.copies.receipt(spoken(words).argv) ?? (await run(ran, ...words)),
        configurable: true,
    });
    archived(dev, 'tool', 'tool-data', 'git', 'plain', 'other');
    root.hold('git', true);
    root.hold('tool', false);
    root.hold('tool-data', true);
    return { dev, packs, part, root, shelf };
}

// value: the confinement of the proofs, standing for the sandbox `core/engine/system` puts a step under on a Mac.
export function confine(argv: readonly string[]): readonly string[] {
    return ['/usr/bin/sandbox-exec', '-p', 'profile', ...argv];
}

// value: the words every step of Homebrew starts with: its refresh and its autoremove off.
export const brewing = ['env', 'HOMEBREW_NO_AUTO_UPDATE=1', 'HOMEBREW_NO_AUTOREMOVE=1', 'brew'];

export const zed = "kind: plugin\nsummary: 'An editor.'\napp:\n    install:\n        cask: zed\n";

// value: a fake Mac where only the confined script is refused and a successful cask install changes the listing.
export function aMac(
    confined: ((argv: readonly string[]) => readonly string[]) | undefined,
): readonly [Machine, Shelf] {
    const shelf = new Shelf();
    const part = compose({
        confine: confined,
        escalates,
        plugin: async (_context, name) => {
            const raw = name === 'zed' ? zed : plugins.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        plugins: async () => await Promise.resolve(['script', 'zed']),
        shelf,
    });
    const machine = homeless(newMachine('mac', part))
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer('', 0, 'brew', 'list', '--cask')
        .answer(cask('zed'), 0, 'brew', 'info', '--cask', '--json=v2', 'zed')
        .answer('', 0, ...brewing, 'install', '--cask', 'zed')
        .answer('', 0, '/bin/sh', '-c', 'install-it')
        .answer(
            'sh: /usr/bin/osascript: Operation not permitted\n',
            126,
            ...confine(['/bin/sh', '-c', 'install-it']),
        );
    const { run } = machine;
    Object.defineProperty(machine, 'run', {
        value: async (...[ran, ...words]: Parameters<typeof run>) => {
            const answer = await run(ran, ...words);
            if (answer.exit === 0 && words.join(' ').endsWith('brew install --cask zed')) {
                machine.answer('zed\n', 0, 'brew', 'list', '--cask');
            }
            return answer;
        },
    });
    return [machine, shelf];
}

// value: a Mac of the proofs that holds Bun, with one plugin, `bunned`, installed by Bun, and what Bun's registry answers of its name;
// Bun installs it bare, or at the 3.1.0 its registry holds it at.
export function bunned(answer: string, exit: number): Machine {
    const manifest = encoder.encode(
        "kind: plugin\nsummary: 'By bun.'\napp:\n    install:\n        bun: tool\n",
    );
    const part = compose({
        escalates,
        plugin: async (_context, name) =>
            await Promise.resolve(
                name === 'bunned'
                    ? ([manifest, true] as const)
                    : ([new Uint8Array(), false] as const),
            ),
        plugins: async () => await Promise.resolve(['bunned']),
        shelf: new Shelf(),
    });
    return homeless(newMachine('mac', part))
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer('', 0, 'brew', 'list', '--cask')
        .answer('1.4.5\n', 0, 'bun', '--version')
        .answer('', 0, 'bun', 'pm', 'ls', '-g')
        .answer(answer, exit, 'bun', 'pm', 'view', 'tool', '--json')
        .answer('', 0, 'bun', 'add', '-g', 'tool')
        .answer('', 0, 'bun', 'add', '-g', 'tool@3.1.0');
}

// value: the address of the proofs' fetched script, and the plugin that fetches it.
export const address = 'https://get.example/install.sh';

export const fetchedPlugin = `kind: plugin\nsummary: 'A fetched script.'\napp:\n    install:\n        script:\n            - url: ${address}\n              installed-if: { path: ~/.it }\n`;

// value: the words of a fetch of an address, as a machine runs them.
export function fetchOf(from: string): readonly string[] {
    return `curl -fsSL --globoff --proto =https --proto-redir =https --connect-timeout 20 --max-time 60 --max-filesize 131072 -K - < url_=_"${from}"`
        .split(' ')
        .map((word) => word.replace('url_=_', 'url = '));
}

// value: what the address serves, and the script that runs it, on a machine of the proofs.
export function serve(dev: Machine, body: string): void {
    dev.answer(body, 0, ...fetchOf(address)).answer('', 0, '/bin/sh', '-c', body);
}
