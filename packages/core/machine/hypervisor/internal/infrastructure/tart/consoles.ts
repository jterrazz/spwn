import { noFile } from '../../../../../engine/system/contract/errors.ts';
import type { Files, Tail } from '../../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Share } from '../../../contract/hypervisor.ts';
import type { Console } from '../../application/gateway/technology.ts';
import { absent, nothing } from './said.ts';

// value: the folder of the consoles of the guests, in the engine's own folder of data, and how much of the end of one is
// read: a guest on for weeks writes far more.
const consoles = 'consoles';
export const runBound = 64 * 1024 * 1024;

// invariant: `tart` 2.42.0 opens the path of a console twice, to read what the guest is typed and to write what it says
// (`Run.swift`), so a file named by its path types the guest its own words back, which its login answers for ever. A
// console is handed to `tart` as its standard input, one file opened once, and named by that descriptor: on a Mac both
// openings share its one place, always past the last word written, so the guest is typed nothing.
const handed = '/dev/fd/0';

// value: what a run of a guest is told, and the file of its console it is handed, none with no folder of data.
type Told = { readonly args: readonly string[]; readonly onto: string | undefined };

// value: the words of a console, from its first whole line on when its start was left out.
function decoded({ bytes, cut }: Tail): string {
    const from = cut ? bytes.indexOf(0x0a) + 1 : 0;
    return new TextDecoder().decode(bytes.subarray(from));
}

// value: the consoles of the guests: what each guest's last run wrote, in the engine's folder of data when one is
// given, and what each run said as it ended, held in the engine's memory alone.
export class Consoles {
    files: Files | undefined;
    readonly #data: string;
    readonly #said = new Map<string, string>();

    constructor(data: string) {
        this.#data = data;
    }

    // value: what the last run of a guest said as it ended, kept until its next run; empty forgets it.
    remember(name: string, said: string): void {
        if (said === '') {
            this.#said.delete(name);
            return;
        }
        this.#said.set(name, said);
    }

    told(name: string): string {
        return this.#said.get(name) ?? '';
    }

    // invariant: a run writes its guest's serial console to a file of its own in the engine's folder of data, emptied
    // before the run so the console is one run's, and made there first, since a console that is not there
    // starts nothing. None of the console before it is read, so its length never keeps a guest from starting; a link, or a file of
    // another, is refused and never emptied. Each share is one `--dir`, its folder, then `ro` when the guest may only read it, then its tag. With no
    // folder of data, a proof that names none, the run writes no console.
    async ran(context: Context, name: string, shares: readonly Share[]): Promise<Told> {
        const args = ['run', '--no-graphics'];
        let onto: string | undefined;
        if (this.files !== undefined) {
            const console = `${consoles}/${name}`;
            await this.files.make(context, consoles);
            let seen = nothing;
            try {
                const before = await this.files.tail(context, console, 0);
                ({ seen } = before);
            } catch (error) {
                if (held(error)?.mode.code !== noFile.code) {
                    throw error;
                }
            }
            await this.files.write(context, console, { data: new Uint8Array(), mode: 0o600, seen });
            onto = `${this.#data}/${console}`;
            args.push('--serial-path', handed);
        }
        for (const share of shares) {
            args.push(`--dir=${share.folder}:${share.readOnly ? 'ro,' : ''}tag=${share.tag}`);
        }
        this.remember(name, '');
        return { args, onto };
    }

    // invariant: the console is the end of the file the last run of the guest wrote, read through the door of the engine's folder
    // of data, then what that run said; a guest that never ran here has neither.
    async read(context: Context, name: string): Promise<Console> {
        const said = this.told(name);
        const written = await this.#written(context, name);
        return {
            console: written === undefined ? '' : decoded(written),
            said,
        };
    }

    async #written(context: Context, name: string): Promise<Tail | undefined> {
        if (this.files === undefined) {
            return undefined;
        }
        try {
            return await this.files.tail(context, `${consoles}/${name}`, runBound);
        } catch (error) {
            if (absent(error)) {
                return undefined;
            }
            throw error;
        }
    }

    // invariant: a guest renamed takes its console with it, as much of its end as a read gives: written at its new name
    // over what was there, then removed from its old one only while it is still the file that was read, and what its last run said kept under its new
    // name; a guest that never ran has none to carry.
    async carried(context: Context, from: string, to: string): Promise<void> {
        this.remember(to, this.told(from));
        this.remember(from, '');
        const read = await this.#written(context, from);
        if (this.files === undefined || read === undefined) {
            return;
        }
        let seen = nothing;
        try {
            const there = await this.files.tail(context, `${consoles}/${to}`, 0);
            ({ seen } = there);
        } catch {
            seen = nothing;
        }
        await this.files.write(context, `${consoles}/${to}`, {
            data: read.bytes,
            mode: 0o600,
            seen,
        });
        await this.files.remove(context, `${consoles}/${from}`, read.seen);
    }

    // invariant: a guest deleted leaves nothing of its own in the engine's folder of data: its console goes with it,
    // however long it is, and what its last run said is forgotten.
    async forgotten(context: Context, name: string): Promise<void> {
        this.remember(name, '');
        if (this.files === undefined) {
            return;
        }
        let read;
        try {
            read = await this.files.tail(context, `${consoles}/${name}`, 0);
        } catch {
            return;
        }
        await this.files.remove(context, `${consoles}/${name}`, read.seen);
    }
}
