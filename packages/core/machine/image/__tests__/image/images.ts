import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Process } from '../../../../kernel/record/process.ts';
import { open } from '../../../../kernel/record/record.ts';
import type { Book, Shelf } from '../../../../kernel/record/record.ts';
import { fake } from '../../../hypervisor/__tests__/environment/fake.ts';
import type { Technology } from '../../../hypervisor/__tests__/environment/technology.adapter.ts';
import type { Hypervisor, System } from '../../../hypervisor/contract/hypervisor.ts';
import type { Builds } from '../../composition.ts';
import { digest } from '../../internal/application/digest.ts';
import type { Library } from '../../internal/application/gateway/store.ts';
import { Images } from '../../internal/application/images.ts';
import { fetched as known } from '../../internal/domain/image.ts';
import { underway } from '../../internal/infrastructure/own/interrupted.ts';
import { document, store, written } from '../../internal/infrastructure/own/record.ts';
import type { ImageRecord } from '../../internal/infrastructure/own/record.ts';
import { Images as Own } from '../../internal/infrastructure/own/store.ts';

export const pinned =
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd';
export const xcode =
    'ghcr.io/cirruslabs/macos-tahoe-xcode@sha256:f8315a2f627daf64ab2c4e11d29a4d267953902a16151ee28fcdd7185927c317';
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

// value: a record laid on the shelf under a key that is not its own name, as a memory edited by hand may hold one.
export function plantAt(shelf: Process, key: string, kept: ImageRecord): void {
    shelf.plant(store.name, key, written(kept));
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
    // value: the identity kept with the record of a build guest, by its name.
    readonly proved = new Map<string, string>();
    readonly underway = underway().underway;
    readonly machines = new Set<string>();
    readonly baked: string[] = [];
    readonly marked: boolean[] = [];
    readonly sealed: string[] = [];
    readonly running: boolean[] = [];
    fail: Error | undefined;
    // value: the boot of a build guest, answered at once when none is said.
    wakes: ((context: Context, guest: string) => Promise<void>) | undefined;
    unsealed: Error | undefined;
    // value: every guest made from an image that was asked whether the public password is refused, and what it answers.
    readonly read: string[] = [];
    open: Error | undefined;
    readonly #runs: (guest: string) => boolean;
    // value: whether a guest of that name is there: a record of none holds nothing, as the machine brick reads it.
    readonly #stands: (guest: string) => Promise<boolean>;

    constructor(
        runs: (guest: string) => boolean,
        stands: (guest: string) => Promise<boolean> = async () => await Promise.resolve(true),
    ) {
        this.#runs = runs;
        this.#stands = stands;
    }

    builds(): Builds {
        return {
            awake: async (context, guest) => {
                await this.wakes?.(context, guest);
            },
            bake: async (_context, guest, file) => {
                this.baked.push(`bake ${guest} ${file}`);
                this.marked.push(this.made.has(guest));
                failing(this.fail);
                await Promise.resolve();
            },
            holds: async (_context, name) =>
                await Promise.resolve(
                    this.machines.has(name) ? 'machine' : this.made.has(name) ? 'build' : undefined,
                ),
            mark: async (_context, guest, source) => {
                if (this.made.has(guest) && (await this.#stands(guest))) {
                    throw new Error(`${guest} is taken`);
                }
                this.made.set(guest, source);
                await Promise.resolve();
            },
            prove: async (_context, guest, identity) => {
                this.proved.set(guest, identity);
                await Promise.resolve();
            },
            readBack: async (_context, guest) => {
                this.read.push(guest);
                this.running.push(this.made.has(guest) && this.#runs(guest));
                failing(this.open);
                await Promise.resolve();
            },
            seal: async (_context, guest, system: System) => {
                this.sealed.push(`seal ${guest} ${system}`);
                this.running.push(this.made.has(guest) && this.#runs(guest));
                failing(this.unsealed);
                await Promise.resolve();
            },
            underway: this.underway,
            unfinished: async () =>
                await Promise.resolve(
                    [...this.made].map(([guest, source]) => ({
                        base: source,
                        guest,
                        identity: this.proved.get(guest) ?? '',
                    })),
                ),
            unmark: async (_context, guest) => {
                this.made.delete(guest);
                this.proved.delete(guest);
                await Promise.resolve();
            },
        };
    }
}

// value: an act that fails with the error it is handed, and ends when it is handed none.
function failing(error: Error | undefined): void {
    if (error !== undefined) {
        throw error;
    }
}

// value: the Machinefiles of a project, each resolved to its keys, as the Machinefile's own brick reads them.
export type Project = Map<string, Map<string, string>>;

export function read(
    project: Project,
): (context: Context, file: string) => Promise<ReadonlyMap<string, string>> {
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

// value: a completed image built from the pinned Ubuntu source by the same recipe as the build proofs.
export function builtBase() {
    return {
        store: store.name,
        key: 'base',
        document: written({
            name: 'base',
            source: base,
            fetched: fetched.toJSON(),
            machinefile: 'machines/base.yaml',
            recipe: digest(from(base)),
            sealed: true,
            system: 'linux',
        }),
    };
}

// value: the images of this build over a fake hypervisor whose registry holds the Ubuntu base by its digest, a memory
// that keeps the records of the images, and the build's own records and image phase in memory.
export function builder(
    technology: Technology,
    shelf: Shelf,
    files: Project,
    { library, opened = fake(technology) }: { library?: Library; opened?: Hypervisor } = {},
): readonly [Images, Built] {
    technology.registry(base, 'linux');
    const b = new Built(
        (guest) => technology.where(guest) !== '',
        async (guest) => {
            const guests = await technology.guests();
            return guests.some((one) => one.name === guest);
        },
    );
    return [
        new Images({
            known,
            ...(library === undefined ? {} : { library }),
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
