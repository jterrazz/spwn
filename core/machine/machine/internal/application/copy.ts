import type { Files } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Copied } from '../../contract/documents.ts';
import type { CopyInput } from '../../contract/inputs.ts';
import { badPath, exists, hostFailed, unpinned, unreached } from '../../contract/modes.ts';
import { ended, homed, keptApart, landed, readName, taken, unreachable } from '../domain/copy.ts';
import { joined } from '../domain/mac.ts';
import { unshared } from '../domain/machine.ts';
import { runs } from '../domain/made.ts';
import { base, clean, isAbsolute } from '../domain/paths.ts';
import { writer } from '../domain/scripts.ts';
import { ran, summed, words } from './carried.ts';
import type { Load } from './carried.ts';
import { fetched } from './fetched.ts';
import type { Guests, Shell } from './gateway/guest.ts';
import type { Machines } from './machines.ts';
import { is, isFolder, packed, unpacked } from './packed.ts';

// value: the owner's home as a copy reaches it: its absolute path, and the door of its files, which follows no link.
export type Home = { readonly files: Files; readonly path: string };

// value: one end of a copy: a machine and a path in it, or a path of this Mac below the home, the machine then empty.
export type End = { readonly machine: string; readonly path: string };

const decoder = new TextDecoder();

// value: what a copy needs: the machines, to find the ones it names; the way into them, under the host key pinned for
// each; the owner's home; and the folder a path of this Mac that is not absolute is read from.
//
// invariant: a copy carries its source whole, a file or a folder, held to its bounds, its bytes never read as text, and
// says that it is done only once what landed has the size and the sum of what was read; one cut or altered on its way
// is refused, with nothing at its destination's name but what was there. A file keeps its bits of permission, 0755 at
// most. It never touches what is there unless it is asked (`--overwrite`), when what is there, a file or a folder, is
// replaced whole, never merged, and only once what came has landed whole beside it: a file of this Mac is written
// through the door of the home; a file of a machine by its user `admin`, never root. A folder carries folders and
// files alone, each by a clean path below it: a link, a device or a path that climbs out refuses the whole copy before
// anything is written on this Mac. A machine is reached only running, through the dial under the host key pinned for
// it, each path handed to a fixed script as its parameter and never written into it; this Mac only below the home,
// never a link, the home whole, or a folder whose name starts with a dot or Library at its top, where keys and the
// files of each Spwn live.
export class Copier {
    readonly guests: Guests;
    readonly home: ((context: Context) => Promise<Home>) | undefined;
    readonly machines: Machines;
    readonly project: string;

    constructor(given: {
        readonly guests: Guests;
        readonly home: ((context: Context) => Promise<Home>) | undefined;
        readonly machines: Machines;
        readonly project: string;
    }) {
        this.guests = given.guests;
        this.home = given.home;
        this.machines = given.machines;
        this.project = given.project;
    }

    // value: the two ends of a copy, one of them a machine that runs.
    async ends(context: Context, input: CopyInput): Promise<readonly [from: End, to: End]> {
        const from = await this.end(context, input.source);
        const to = await this.end(context, input.destination);
        if (from.machine === '' && to.machine === '') {
            throw badPath.of(`${input.destination}: a copy has a machine at one end`);
        }
        return [from, to];
    }

    async copy(context: Context, input: CopyInput): Promise<Copied> {
        const [from, to] = await this.ends(context, input);
        const over = async (read: Load): Promise<Copied> => {
            const destination = await this.write(context, to, read, input.overwrite === 'true');
            return { source: input.source, destination, bytes: read.size };
        };
        if (from.machine === '') {
            return await over(await this.read(context, from.path));
        }
        const name = readName(from.machine, from.path, base(from.path.replace(/\/$/u, '')));
        const shell = await this.dial(context, from.machine);
        try {
            return await over(await fetched(context, shell, from, name));
        } finally {
            await shell.close();
        }
    }

    async opened(context: Context, raw: string): Promise<Home> {
        if (this.home === undefined) {
            throw badPath.of(`${raw}: Spwn was handed no home folder, and a copy needs one`);
        }
        try {
            return await this.home(context);
        } catch (error) {
            throw badPath.because(raw, error);
        }
    }

    // invariant: `<machine>:<path>` names a machine that runs, by the machines' grammar, and a path that climbs by no
    // `..`; a path with no machine is of this Mac, below the home, a path that is not absolute read from the project.
    private async end(context: Context, raw: string): Promise<End> {
        const end = ended(raw);
        if ('mac' in end) {
            return await this.mac(context, end.mac);
        }
        const found = await this.machines.machine(context, end.machine);
        runs(found);
        return { machine: found.id, path: homed(raw, end.path) };
    }

    private async mac(context: Context, raw: string): Promise<End> {
        const home = await this.opened(context, raw);
        const full = !isAbsolute(raw) && isAbsolute(this.project) ? joined(this.project, raw) : raw;
        const root = `${home.path.replace(/\/$/u, '')}/`;
        const cleaned = clean(full);
        const below = cleaned.startsWith(root) ? cleaned.slice(root.length) : '';
        const apart = async (): Promise<string | undefined> => {
            try {
                return (await home.files.under(context, below, unshared)) ? keptApart : undefined;
            } catch (error) {
                throw badPath.because(raw, error);
            }
        };
        const refused = unreachable(isAbsolute(full) ? below : '') ?? (await apart());
        if (refused !== undefined) {
            throw badPath.of(`${raw}: ${refused}`);
        }
        return { machine: '', path: below };
    }

    // value: what a path of this Mac holds, as a copy carries it.
    async read(context: Context, path: string): Promise<Load> {
        const home = await this.opened(context, path);
        try {
            return await packed(context, home.files, path);
        } catch (error) {
            throw badPath.because(path, error);
        }
    }

    private async write(
        context: Context,
        to: End,
        carried: Load,
        overwrite: boolean,
    ): Promise<string> {
        if (to.machine === '') {
            const home = await this.opened(context, to.path);
            const at = (await isFolder(context, home.files, to.path))
                ? joined(to.path, carried.name)
                : to.path;
            try {
                await unpacked({ context, files: home.files }, at, carried, overwrite);
            } catch (error) {
                if (is(error, hostFailed) || is(error, unreached)) {
                    throw error;
                }
                throw is(error, exists)
                    ? exists.of(joined(home.path, at))
                    : badPath.because(joined(home.path, at), error);
            }
            return joined(home.path, at);
        }
        const shell = await this.dial(context, to.machine);
        try {
            const keep = overwrite ? 'replace' : 'keep';
            const sent = carried.folder
                ? ['folder', String(carried.bytes.length), summed(carried.bytes), '755']
                : [
                      'file',
                      String(carried.size),
                      carried.sum,
                      carried.mode.toString(8).padStart(3, '0'),
                  ];
            const said = await ran(context, shell, {
                input: carried.folder ? carried.bytes : carried.parts(),
                machine: to.machine,
                words: ['sh', '-c', writer, 'sh', to.path, carried.name, keep, ...sent],
            });
            if (said.exit === taken) {
                throw exists.of(landed(to.machine, decoder.decode(said.output)));
            }
            if (said.exit !== 0) {
                throw hostFailed.because(to.machine, words(said));
            }
            return landed(to.machine, decoder.decode(said.output));
        } finally {
            await shell.close();
        }
    }

    // invariant: a machine is dialed only under the host key pinned for it; one with none is `machine.unpinned`.
    async dial(context: Context, name: string): Promise<Shell> {
        let pin: string;
        try {
            pin = await this.guests.pinned(context, name);
        } catch (error) {
            throw unpinned.because(name, error);
        }
        if (pin === '') {
            throw unpinned.of(name);
        }
        try {
            return await this.guests.dial(context, name, pin);
        } catch (error) {
            throw unreached.because(name, error);
        }
    }
}
