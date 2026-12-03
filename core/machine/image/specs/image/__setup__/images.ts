import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { open } from '../../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../../kernel/record/record.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import type { Hypervisor, System } from '../../../../hypervisor/contract/hypervisor.ts';
import { fake } from '../../../../hypervisor/specs/__setup__/fake.ts';
import type { Technology } from '../../../../hypervisor/specs/hypervisor/__setup__/technology.adapter.ts';
import { Images } from '../../../internal/application/images.ts';
import { fetched as known } from '../../../internal/domain/image.ts';
import { document, Images as Own, store, written } from '../../../internal/infrastructure/own/store.ts';
import type { Builds, ImageRecord } from '../../../internal/infrastructure/own/store.ts';

export const pinned =
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd';
export const older =
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:1111111111111111111111111111111111111111111111111111111111111111';
export const base =
    'ghcr.io/cirruslabs/ubuntu@sha256:2222222222222222222222222222222222222222222222222222222222222222';
export const tagged = 'ghcr.io/cirruslabs/ubuntu:24.04';
export const devFile = 'machines/dev.yaml';
export const devGuest = 'build-dev';

// value: the time every fetch and build of the proofs ends at.
export const fetched = new Date(Date.UTC(2026, 10, 30, 9, 0, 0));

export function clock(): Date {
    return fetched;
}

// value: the book of the images' records on a shelf, as the brick opens it.
export function bookOn(shelf: Shelf): Book<ImageRecord> {
    return open(store, document, shelf);
}

// value: a record written as the memory keeps it, laid on the shelf at its name as another run left it.
export function plant(shelf: Process, kept: ImageRecord): void {
    shelf.plant(store.name, kept.name, written(kept));
}

// value: the code a failure carries, empty when it answered.
export async function code(done: Promise<unknown>): Promise<string> {
    try {
        await done;
    } catch (error) {
        return held(error)?.mode.code ?? `not a failure: ${String(error)}`;
    }
    return '';
}

// value: the message a failure says, empty when it answered.
export async function said(done: Promise<unknown>): Promise<string> {
    try {
        await done;
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return '';
}

// value: the images of this build over a fake hypervisor whose registry holds the pinned macOS image and an older one,
// and a memory that keeps the records of the images fetched.
export function images(technology: Technology, shelf: Shelf): Images {
    technology.registry(pinned, 'macos').registry(older, 'macos');
    const opened = fake(technology);
    return new Images({
        known,
        store: new Own({
            book: bookOn(shelf),
            builds: {},
            clock,
            open: async () => await Promise.resolve(opened),
        }),
    });
}

// value: what a build is handed, held in memory: the made-by-Spwn records of the machines, as the machine brick keeps
// them, and every image phase carried out, each said as `bake <guest> <file>`, with whether the guest was Spwn's by
// its record when its phase ran; and every login its base gave a guest locked, said as `seal <guest> <system>`, with
// whether the guest still ran, and whether it was Spwn's, then.
export class Built {
    readonly made = new Map<string, string>();
    readonly baked: string[] = [];
    readonly marked: boolean[] = [];
    readonly sealed: string[] = [];
    readonly running: boolean[] = [];
    fail: Error | undefined;
    unsealed: Error | undefined;
    readonly #runs: (guest: string) => boolean;

    constructor(runs: (guest: string) => boolean) {
        this.#runs = runs;
    }

    builds(): Builds {
        return {
            bake: async (_context, guest, file) => {
                this.baked.push(`bake ${guest} ${file}`);
                this.marked.push(this.made.has(guest));
                await this.#failing(this.fail);
            },
            mark: async (_context, guest, from) => {
                if (this.made.has(guest)) {
                    throw new Error(`${guest} is taken`);
                }
                this.made.set(guest, from);
                await Promise.resolve();
            },
            seal: async (_context, guest, system: System) => {
                this.sealed.push(`seal ${guest} ${system}`);
                this.running.push(this.made.has(guest) && this.#runs(guest));
                await this.#failing(this.unsealed);
            },
            unmark: async (_context, guest) => {
                this.made.delete(guest);
                await Promise.resolve();
            },
        };
    }

    async #failing(error: Error | undefined): Promise<void> {
        if (error !== undefined) {
            throw error;
        }
        await Promise.resolve();
    }
}

// value: the Machinefiles of a project, each resolved to its keys, as the Machinefile's own brick reads them.
export type Project = Map<string, Map<string, string>>;

export function read(project: Project): (context: Context, file: string) => Promise<ReadonlyMap<string, string>> {
    return async (_context, file) => {
        const declared = project.get(file);
        if (declared === undefined) {
            throw new Error(`${file} is no file of the project`);
        }
        return await Promise.resolve(new Map(declared));
    };
}

export function from(source: string): Map<string, string> {
    return new Map([
        ['vm', `{"image":{"from":"${source}"}}`],
        ['plugins', '["git"]'],
    ]);
}

// value: the images of this build over a fake hypervisor whose registry holds the Ubuntu base by its digest, a memory
// that keeps the records of the images, and the build's own records and image phase in memory.
export function builder(
    technology: Technology,
    shelf: Shelf,
    files: Project,
    opened: Hypervisor = fake(technology),
): readonly [Images, Built] {
    technology.registry(base, 'linux');
    const b = new Built((guest) => technology.where(guest) !== '');
    return [
        new Images({
            known,
            recipes: read(files),
            store: new Own({
                book: bookOn(shelf),
                builds: b.builds(),
                clock,
                open: async () => await Promise.resolve(opened),
            }),
        }),
        b,
    ];
}
