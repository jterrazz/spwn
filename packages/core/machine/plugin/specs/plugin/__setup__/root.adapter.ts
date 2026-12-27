import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { spoken, writtenDown } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import {
    rootKept,
    rootUnsupervised,
    tooLong,
} from '../../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { Admin, Authorized, RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Machine as Handle } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { Copies } from './copies.adapter.ts';
import type { Shelf } from './shelf.adapter.ts';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: the one step a refresh of apt's lists runs as root.
const refresh = 'apt-get update -qq';

function said(command: Command): string {
    const words = [command.program, ...(command.args ?? [])];
    return spoken(writtenDown(words, command.input)).argv.join(' ');
}

function programOf(line: string): string {
    return line.split(' ', 1).join('');
}

// value: the port of root of the proofs. What it runs changes what the machine holds, as dpkg-query reads it: an
// install of `tool` lands, one of `tool-data` lands unless its guard dies, and a removal takes what it names. Each
// authorization sees the records the shelf holds at that moment. It holds the proof's own copy of the Library too,
// and of the files the store keeps for it, each by `<plugin>/<from>`, which a proof may change under it. Told a
// command, it answers it, once run, as a step whose guard was killed or ran past its bound in a guest; told that its
// rights stay, their end fails as sudo's does when it does not drop them.
// A refresh of apt's lists, a step of the plan it authorizes, is said in `refreshed` with how many commands the
// machine had run by then, calls `refreshing` as it runs, so a proof may change what apt-cache answers after it, and
// answers `refreshExit`.
export class Root implements RootPort {
    machine: Machine | undefined;
    readonly asked: string[][] = [];
    readonly seen: ReadonlyMap<string, string>[] = [];
    first: ReadonlyMap<string, string> | undefined;
    readonly ran: string[] = [];
    readonly #statuses = new Map<string, string>();
    readonly copies = new Copies();
    readonly held = new Map<string, boolean>();
    readonly machines: string[] = [];
    readonly library: Map<string, string>;
    readonly files = new Map<string, string>();
    ended = 0;
    keeps = false;
    unsupervised = '';
    fails = '';
    failing: (() => void) | undefined;
    tooLong = '';
    authorizing: (() => void) | undefined;
    readonly refreshed: number[] = [];
    refreshExit = 0;
    refreshing: (() => void) | undefined;
    readonly #shelf: Shelf;

    constructor(shelf: Shelf, library: ReadonlyMap<string, string>) {
        this.#shelf = shelf;
        this.library = new Map(library);
    }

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
                if (this.keeps) {
                    throw rootKept.of('/usr/bin/sudo');
                }
                await Promise.resolve();
            },
            run: async (ran: Context, command: Command) => await this.#run(ran, command),
        };
    };

    hold(name: string, held: boolean): void {
        this.dpkg(name, held ? 'install ok installed' : '');
    }

    dpkg(name: string, status: string): void {
        const held = status !== '';
        this.held.set(name, status === 'install ok installed');
        if (held) {
            this.copies.add(`apt:${name}`);
        } else {
            this.copies.delete(`apt:${name}`);
        }
        this.#statuses.set(name, status);
        const listing = [...this.#statuses]
            .filter(([, value]) => value !== '')
            .map(([pkg, value]) => `${pkg}\t${value}\n`)
            .join('');
        this.machine?.answer(
            listing,
            0,
            'dpkg-query',
            '--show',
            format.replace('Version', 'Package}\\t${Status'),
        );
        this.machine?.answer('1.0\n', held ? 0 : 1, 'dpkg-query', '--show', format, name);
    }

    #apply(line: string): void {
        const name = /^apt-get install -y -qq --no-remove (?<name>[^ =]+)=/u.exec(line)?.groups
            ?.name;
        if (name !== undefined && name !== 'tool-data' && this.held.get(name) !== true) {
            this.hold(name, true);
        }
        if (line.startsWith('apt-get remove -y -qq ')) {
            for (const pkg of line.split(' ').slice(4)) {
                this.hold(pkg, false);
            }
        }
    }

    #output(line: string, command: Command): string {
        const [name = '', version] = command.args?.at(-1)?.split('=') ?? [];
        return line.startsWith('apt-get install ') && this.held.get(name) !== true
            ? `Unpacking ${name} (${version}) ...\n`
            : '';
    }

    async #run(
        context: Context,
        command: Command,
    ): Promise<{ errors: string; exit: number; output: string }> {
        const line = said(command);
        this.ran.push(line);
        if (line === refresh) {
            this.refreshed.push(this.machine?.ran.length ?? 0);
            this.refreshing?.();
            return { errors: '', exit: this.refreshExit, output: '' };
        }
        this.first ??= await this.#shelf.rows(context);
        if (line === this.fails) {
            this.failing?.();
            return { errors: '', exit: 100, output: '' };
        }
        const output = this.#output(line, command);
        this.#apply(line);
        if (line === this.unsupervised) {
            throw rootUnsupervised.of(programOf(line));
        }
        if (
            line.startsWith('apt-get install -y -qq --no-remove tool-data=') &&
            this.held.get('tool-data') !== true
        ) {
            this.hold('tool-data', true);
        }
        if (line === this.tooLong) {
            throw tooLong.of(programOf(line));
        }
        return { errors: '', exit: 0, output };
    }
}
