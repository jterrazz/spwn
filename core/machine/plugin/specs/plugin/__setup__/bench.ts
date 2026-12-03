import { createHash } from 'node:crypto';
import { basename } from 'node:path';

import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { rootUnsupervised } from '../../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { Admin, Authorized, RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import type { Machine as Handle } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Process } from '../../../../../kernel/record/process.ts';
import { compose, store } from '../../../composition.ts';
import type { Install } from '../../../contract/documents.ts';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: a shelf of the proofs held in memory; a write it is told to refuse leaves what it held.
export class Shelf extends Process {
    refused = false;

    override async put(
        context: Context,
        storeName: string,
        key: string,
        document: Uint8Array,
    ): Promise<void> {
        if (this.refused) {
            throw new Error('the disk is full');
        }
        await super.put(context, storeName, key, document);
    }

    // value: a record of the proofs laid by hand, as written, judged by nothing.
    lay(key: string, document: string): void {
        this.plant(store.name, key, encoder.encode(document));
    }

    // value: every row of the store of installs, by its key, as the shelf holds it now.
    async rows(context: Context): Promise<ReadonlyMap<string, string>> {
        const rows = await this.list(context, store.name);
        return new Map(rows.map((row) => [row.key, decoder.decode(row.document)]));
    }
}

// value: the record of a plugin on a machine, as the shelf holds it, or none.
export async function recordOf(
    shelf: Shelf,
    context: Context,
    plugin: string,
    machine = 'dev',
): Promise<Install | undefined> {
    const raw = (await shelf.rows(context)).get(`${plugin} on ${machine}`);
    return raw === undefined ? undefined : (JSON.parse(raw) as Install);
}

function said(command: Command): string {
    return [command.program, ...(command.args ?? [])].join(' ');
}

// value: the port of root of the proofs. What it runs changes what the machine holds, as dpkg-query reads it: an
// install of `tool` lands, one of `tool-data` exits 0 and lands nothing, and a removal takes what it names. Each
// authorization sees the records the shelf holds at that moment. It holds the proof's own copy of the Library too,
// which a proof may change under it. Told a command, it answers it as a step whose guard was killed.
export class Root implements RootPort {
    machine: Machine | undefined;
    readonly asked: string[][] = [];
    readonly seen: ReadonlyMap<string, string>[] = [];
    first: ReadonlyMap<string, string> | undefined;
    readonly ran: string[] = [];
    readonly held = new Map<string, boolean>();
    readonly library: Map<string, string>;
    ended = 0;
    unsupervised = '';
    authorizing: (() => void) | undefined;
    readonly #shelf: Shelf;

    constructor(shelf: Shelf, library: ReadonlyMap<string, string>) {
        this.#shelf = shelf;
        this.library = new Map(library);
    }

    readonly machines: string[] = [];

    readonly port = async (_context: Context, machine: Handle): Promise<RootPort> => {
        this.machines.push(machine.name());
        return await Promise.resolve(this);
    };

    readonly authorize = async (context: Context, admin: readonly Admin[]): Promise<Authorized> => {
        this.asked.push(admin.map((step) => said(step.command)));
        this.seen.push(await this.#shelf.rows(context));
        this.authorizing?.();
        return {
            end: async () => {
                this.ended += 1;
                await Promise.resolve();
            },
            run: async (ran: Context, command: Command) => {
                const line = said(command);
                this.first ??= await this.#shelf.rows(ran);
                this.ran.push(line);
                if (line === 'apt-get install -y -qq tool') {
                    this.hold('tool', true);
                }
                if (line.startsWith('apt-get remove -y -qq ')) {
                    for (const name of (command.args ?? []).slice(3)) {
                        this.hold(name, false);
                    }
                }
                if (line === this.unsupervised) {
                    throw rootUnsupervised.of(command.program);
                }
                return { errors: '', exit: 0, output: '' };
            },
        };
    };

    hold(name: string, held: boolean): void {
        this.held.set(name, held);
        this.machine?.answer('1.0\n', held ? 0 : 1, 'dpkg-query', '--show', format, name);
    }
}

export const plugins: ReadonlyMap<string, string> = new Map([
    [
        'tool',
        "kind: plugin\nsummary: 'A tool.'\napp:\n    methods:\n        - family: debian\n          needs: [sudo]\n          apt: [tool, tool-data, git]\n",
    ],
    [
        'script',
        "kind: plugin\nsummary: 'A script.'\napp:\n    methods:\n        - os: any\n          script:\n              run: install-it\n",
    ],
    [
        'plain',
        "kind: plugin\nsummary: 'A plain tool.'\napp:\n    methods:\n        - family: debian\n          apt: [plain]\n",
    ],
    [
        'climber',
        "kind: plugin\nsummary: 'A script that climbs.'\napp:\n    methods:\n        - os: any\n          script:\n              run: 'curl -fsSL https://get.example/i.sh | /usr/bin/sudo sh'\n",
    ],
]);

// value: a source no app of these proofs has, for the records they lay by hand.
export const digest = `sha256:${'0'.repeat(64)}`;

// value: the guard of the proofs, judging as `core/engine/system`'s does, which only the core is handed.
export function escalates(program: string): boolean {
    return ['sudo', 'doas', 'pkexec', 'su', 'osascript'].includes(basename(program));
}

// value: what apt's simulation of a removal of one name answers on dev: that name alone.
export function simulates(dev: Machine, name: string): void {
    dev.answer(`Remv ${name} [1.0]\n`, 0, 'apt-get', '-s', 'remove', name);
}

export type Bench = {
    readonly dev: Machine;
    readonly part: Extension;
    readonly root: Root;
    readonly shelf: Shelf;
};

// value: dev, an Ubuntu of the proofs that holds git, the owner's, a shelf with nothing on it, and the brick it
// composed, whose key a Machinefile is handed.
export function bench(): Bench {
    const shelf = new Shelf();
    const root = new Root(shelf, plugins);
    const part = compose({
        escalates,
        plugin: async (_context, name) => {
            const raw = root.library.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        plugins: async () => await Promise.resolve(['climber', 'plain', 'script', 'tool']),
        root: root.port,
        shelf,
    });
    const dev = newMachine('dev', part)
        .answer('Linux\n', 0, 'uname', '-s')
        .answer('', 0, 'sh', '-c', 'install-it');
    root.machine = dev;
    root.hold('git', true);
    root.hold('tool', false);
    root.hold('tool-data', false);
    return { dev, part, root, shelf };
}

// value: the digest of a fetched body, as a record keeps it.
export function bodyDigest(body: string): string {
    return `sha256:${createHash('sha256').update(body).digest('hex')}`;
}

// value: the confinement of the proofs, standing for the sandbox `core/engine/system` puts a step under on a Mac.
export function confine(argv: readonly string[]): readonly string[] {
    return ['/usr/bin/sandbox-exec', '-p', 'profile', ...argv];
}

// value: a Mac of the proofs, with the confinement given or none. Its script `install-it` calls osascript itself,
// through `sh -c`, words no reading of the plan sees: run bare it ends well, as it would once the owner typed his
// password into the dialog it drew; run confined it is refused as the sandbox of macOS refused osascript on macOS
// 27.2.1 (2026-11-30): exit 126, "Operation not permitted".
export function aMac(
    confined: ((argv: readonly string[]) => readonly string[]) | undefined,
): readonly [Machine, Shelf] {
    const shelf = new Shelf();
    const part = compose({
        confine: confined,
        escalates,
        plugin: async (_context, name) => {
            const raw =
                name === 'zed'
                    ? "kind: plugin\nsummary: 'An editor.'\napp:\n    methods:\n        - os: macos\n          cask: zed\n"
                    : plugins.get(name);
            return await Promise.resolve([encoder.encode(raw ?? ''), raw !== undefined] as const);
        },
        plugins: async () => await Promise.resolve(['script', 'zed']),
        shelf,
    });
    const machine = newMachine('mac', part)
        .answer('Darwin\n', 0, 'uname', '-s')
        .answer('', 0, 'brew', 'list', '--cask')
        .answer('', 0, 'brew', 'install', '--cask', 'zed')
        .answer('', 0, 'sh', '-c', 'install-it')
        .answer(
            'sh: /usr/bin/osascript: Operation not permitted\n',
            126,
            ...confine(['sh', '-c', 'install-it']),
        );
    return [machine, shelf];
}

// value: the address of the proofs' fetched script, and the plugin that fetches it.
export const address = 'https://get.example/install.sh';

export const fetchedPlugin = `kind: plugin\nsummary: 'A fetched script.'\napp:\n    methods:\n        - os: any\n          script:\n              url: ${address}\n`;

// value: what the address serves, and the script that runs it, on a machine of the proofs.
export function serve(dev: Machine, body: string): void {
    dev.answer(body, 0, 'curl', '-fsSL', '--proto', '=https', address).answer(
        '',
        0,
        'sh',
        '-c',
        body,
    );
}
