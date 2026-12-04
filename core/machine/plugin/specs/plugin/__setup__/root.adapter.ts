import type { Machine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { rootUnsupervised, tooLong } from '../../../../../engine/system/contract/errors.ts';
import type { Command } from '../../../../../engine/system/contract/local.ts';
import type { Admin, Authorized, RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Machine as Handle } from '../../../../../extension/machine.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Shelf } from './shelf.adapter.ts';

// value: the format dpkg-query is asked for, a field of its own between `${` and `}`, written so.
const format = ['--showformat=$', String.raw`{Version}\n`].join('');

// value: the one step a refresh of apt's lists runs as root.
const refresh = 'apt-get update -qq';

function said(command: Command): string {
    return [command.program, ...(command.args ?? [])].join(' ');
}

// value: the port of root of the proofs. What it runs changes what the machine holds, as dpkg-query reads it: an
// install of `tool` lands, one of `tool-data` exits 0 and lands nothing, and a removal takes what it names. Each
// authorization sees the records the shelf holds at that moment. It holds the proof's own copy of the Library too,
// and of the files the store keeps for it, each by `<plugin>/<from>`, which a proof may change under it. Told a command, it answers it, once run, as a step whose guard was killed, or as one that ran past its bound in a guest.
export class Root implements RootPort {
    machine: Machine | undefined;
    readonly asked: string[][] = [];
    readonly seen: ReadonlyMap<string, string>[] = [];
    first: ReadonlyMap<string, string> | undefined;
    readonly ran: string[] = [];
    readonly held = new Map<string, boolean>();
    readonly machines: string[] = [];
    readonly library: Map<string, string>;
    readonly files = new Map<string, string>();
    ended = 0;
    unsupervised = '';
    tooLong = '';
    authorizing: (() => void) | undefined;
    readonly refreshed: number[] = [];
    refreshEnded = 0;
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
        if (admin.length === 1 && said(admin[0]?.command ?? { program: '' }) === refresh) {
            return this.#refresh();
        }
        this.asked.push(admin.map((step) => said(step.command)));
        this.seen.push(await this.#shelf.rows(context));
        this.authorizing?.();
        return {
            end: async () => {
                this.ended += 1;
                await Promise.resolve();
            },
            run: async (ran: Context, command: Command) => await this.#run(ran, command),
        };
    };

    // invariant: a refresh of apt's lists is its own authorization of its one step, kept apart from the plans': each
    // run of it is said in `refreshed` with how many commands the machine had run by then, and `refreshing` is called
    // as it runs, so a proof may change what apt-cache answers after it. It answers `refreshExit`.
    #refresh(): Authorized {
        return {
            end: async () => {
                this.refreshEnded += 1;
                await Promise.resolve();
            },
            run: async () => {
                this.refreshed.push(this.machine?.ran.length ?? 0);
                this.refreshing?.();
                return await Promise.resolve({ errors: '', exit: this.refreshExit, output: '' });
            },
        };
    }

    hold(name: string, held: boolean): void {
        this.held.set(name, held);
        this.machine?.answer('1.0\n', held ? 0 : 1, 'dpkg-query', '--show', format, name);
    }

    async #run(
        context: Context,
        command: Command,
    ): Promise<{ errors: string; exit: number; output: string }> {
        const line = said(command);
        this.first ??= await this.#shelf.rows(context);
        this.ran.push(line);
        if (line === 'apt-get install -y -qq tool=1.0') {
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
        if (line === this.tooLong) {
            throw tooLong.of(command.program);
        }
        return { errors: '', exit: 0, output: '' };
    }
}
