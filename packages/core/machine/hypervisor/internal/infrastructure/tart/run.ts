import type { Files } from '../../../../../engine/system/contract/files.ts';
import type {
    Command,
    Ending,
    Installed,
    Installs,
    Ran,
    Runner,
} from '../../../../../engine/system/contract/local.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { listOnce } from '../../../contract/once.ts';
import { echo, environment, neighbour, ports, route } from './home.ts';
import { held } from './installed.ts';
import type { On } from './installed.ts';
import { limited, limitOf } from './limits.ts';
import type { Pace } from './limits.ts';
import { fetchedIn } from './listing.ts';
import { writtenDown } from './orphans.ts';
import { refusal } from './said.ts';
import type { Sealed } from './sealing.ts';

// value: what a run of `tart` is held to beside its runner: the time of the wall, the system it runs on, and the wait between two looks of a
// boot, which ends at once when its signal is aborted; `pace` waits the same way between two looks for a sign
// of progress, none where no run is held to a time.
export type Hosting = {
    readonly now: () => number;
    readonly on: On;
    readonly pace: Pace | undefined;
    readonly wait: (ms: number, cancelled?: AbortSignal) => Promise<void>;
};

// value: the engine's own `tart` as the door read it, which each run is held to: the door and the file as it was read,
// and the check of its sum, summed again when the file changed (`sealing.ts`).
export type Own = {
    readonly installed: Installed;
    readonly installs: Installs;
    readonly sealed: Sealed;
};

// value: the runs of one `tart`, by its absolute path, each told the engine's own folder of guests alone.
export class Runs {
    readonly binary: string;
    readonly folder: string;
    readonly hosting: Hosting;
    readonly #runner: Runner;
    // value: the door of the engine's folder of data, where a run for an image is written down while it lasts.
    files: Files | undefined;
    #own: Own | undefined;

    constructor(runner: Runner, folder: string, binary: string, hosting: Hosting) {
        this.#runner = runner;
        this.folder = folder;
        this.binary = binary;
        this.hosting = hosting;
    }

    holding(own: Own): void {
        this.#own = own;
    }

    command(args: readonly string[], onto?: string): Command {
        const command = { args, env: environment(this.folder), program: this.binary };
        return onto === undefined ? command : { ...command, onto };
    }

    // invariant: a run of `tart` is made only once its file was looked at again, is still the one the engine read, and
    // still has the bytes summed at install.
    async run(context: Context, command: Command, before?: () => Promise<void>): Promise<Ran> {
        if (this.#own !== undefined) {
            const { installed, installs, sealed } = this.#own;
            const found = await held(context, installs, {
                at: this.binary,
                on: this.hosting.on,
                was: installed,
            });
            await sealed(context, found);
        }
        if (before) {
            await before();
        }
        const { pace } = this.hosting;
        const limit = limitOf(command);
        if (limit === undefined || pace === undefined) {
            return await this.#written(context, command);
        }
        const moved = async (): Promise<number | undefined> =>
            command.args?.[0] === 'clone' ? await fetchedIn(context, this.files) : undefined;
        return await limited(
            context,
            { command, limit, moved, pace },
            async (within, asked) => await this.#written(within, asked),
        );
    }

    async #written(context: Context, command: Command): Promise<Ran> {
        const at = { files: this.files, runs: this };
        return await writtenDown(
            context,
            at,
            command,
            async (asked) => await this.system(context, asked),
        );
    }

    async signalled(leader: number, signal: Ending): Promise<void> {
        await this.#runner.signalled?.(leader, signal);
    }

    // value: a program of the system's own, run as it is asked.
    async system(context: Context, command: Command): Promise<Ran> {
        return await this.#runner.run(context, command);
    }

    // value: a run that ended well, or the failure of one that did not.
    async ask(
        context: Context,
        name: string,
        args: readonly string[],
        before?: () => Promise<void>,
    ): Promise<Ran> {
        const ran = await this.run(context, this.command(args), before);
        if (ran.exit !== 0) {
            throw refusal(name, args[0] ?? '', ran);
        }
        return ran;
    }

    // value: the guests and the images fetched, as `tart` prints them, asked once by the parts of one read.
    async list(context: Context): Promise<string> {
        return await listOnce(context, this, async () => {
            const ran = await this.ask(context, '', ['list', '--format', 'json']);
            return ran.output;
        });
    }

    // value: available bytes on the filesystem of the VM store, one sample regardless of clone count.
    async space(context: Context) {
        const ran = await this.#runner.run(context, {
            args: ['-Pk', `${this.folder}/vms`],
            env: environment(this.folder),
            program: '/bin/df',
        });
        const rows = ran.output.trim().split('\n');
        const row = /^(?<device>[/]dev[/][^\s]+)\s+\d+\s+\d+\s+(?<blocks>\d+)\s+\d+%\s+.+$/u.exec(
            rows[1] ?? '',
        );
        const device = row?.groups?.device;
        const free = Number(row?.groups?.blocks) * 1024;
        if (
            ran.exit !== 0 ||
            rows.length !== 2 ||
            device === undefined ||
            !Number.isSafeInteger(free)
        ) {
            return;
        }
        return { device, free };
    }

    // value: what the Mac's table of routes says of its default route, by the system's own program.
    async route(context: Context): Promise<Ran> {
        return await this.#runner.run(context, {
            args: ['-n', 'get', 'default'],
            env: environment(this.folder),
            program: route,
        });
    }

    // value: the Mac's hardware ports and the device of each, by the system's own program.
    async ports(context: Context): Promise<Ran> {
        return await this.#runner.run(context, {
            args: ['-listallhardwareports'],
            env: environment(this.folder),
            program: ports,
        });
    }

    // value: what the Mac's table of neighbours says on one interface, numbers alone, with the time each entry has left,
    // by the system's own program.
    async neighbours(context: Context, onto: string): Promise<Ran> {
        return await this.#runner.run(context, {
            args: ['-anl', '-i', onto],
            env: environment(this.folder),
            program: neighbour,
        });
    }

    // value: one echo asked of an address out of one interface, numbers alone, that ends within the seconds given, by
    // the system's own program.
    async echo(context: Context, onto: string, address: string, seconds: number): Promise<Ran> {
        return await this.#runner.run(context, {
            args: ['-n', '-q', '-c', '1', '-t', String(seconds), '-b', onto, address],
            env: environment(this.folder),
            program: echo,
        });
    }
}
