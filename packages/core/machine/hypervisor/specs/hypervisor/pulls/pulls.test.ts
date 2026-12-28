import type { Command } from '../../../../../engine/system/contract/local.ts';
import { leaf } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Disk } from '../../../__tests__/environment/disk.ts';
import type { Runner, Said } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { configured } from '../../../__tests__/hypervisor/places.ts';
import { argsOf, listing, none, told } from '../../../__tests__/hypervisor/told.ts';
import type { Tart } from '../../../internal/infrastructure/tart/tart.ts';

const context = background();
const repository = 'ghcr.io/cirruslabs/ubuntu';
const digest = `sha256:${'a'.repeat(64)}`;
const source = `${repository}@${digest}`;
const folder = `vms/cache/OCIs/${repository}/${digest}`;
const kept = `~/.local/share/${leaf}/${folder}`;

const unused = async (): Promise<boolean> => await Promise.resolve(true);

// value: a `tart` whose cache is on the disk of the proof: a clone pulls the image that is not there, printing what
// the real one prints then, and lists it by its digest, beside the tags told.
class Cache {
    readonly #disk: Disk;
    #tags: readonly string[];
    #fails = false;
    #guests: readonly string[] = [];
    #gone = false;

    constructor(on: Disk, tags: readonly string[] = []) {
        this.#disk = on;
        this.#tags = tags;
    }

    // value: the guests listed beside it, each with a disk of its own, or none.
    beside(guests: readonly string[], disks = guests): this {
        this.#guests = guests;
        for (const guest of disks) {
            this.#disk.lay(`vms/vms/${guest}/disk.img`, new Uint8Array(1024), 0o600);
        }
        return this;
    }

    failing(): this {
        this.#fails = true;
        return this;
    }

    tag(...tags: readonly string[]): this {
        this.#tags = tags;
        return this;
    }

    unmark(): this {
        this.#disk.clear(`${folder}/.spwn-fetched`);
        return this;
    }

    // value: the image as a pull by hand leaves it, whether Spwn, or nobody, had pulled it before.
    pull(): this {
        this.#gone = false;
        this.#disk.lay(`${folder}/disk.img`, new Uint8Array(3 * 1024 * 1024).fill(7), 0o600);
        return this;
    }

    get #there(): boolean {
        return !this.#gone && this.#disk.there(`${folder}/disk.img`);
    }

    readonly answers = (command: Command): Said => {
        const args = command.args ?? [];
        if (args.join(' ') === listing.join(' ')) {
            const row = { Disk: 50, Running: false, Source: 'OCI' };
            const names = this.#there ? [source, ...this.#tags] : [];
            const output = JSON.stringify([
                ...names.map((name) => ({ ...row, Name: name })),
                ...this.#guests.map((name) => ({ ...row, Name: name, Source: 'local' })),
            ]);
            return { errors: '', exit: 0, output };
        }
        if (args[0] === 'delete') {
            this.#gone = true;
        }
        if (args[0] !== 'clone' || this.#there) {
            return none(command);
        }
        this.pull();
        const output = 'pulling manifest...\npulling disk (3.1 GB compressed)...\n0%\n100%\n';
        return this.#fails
            ? { errors: 'no space left on device', exit: 1, output }
            : { errors: '', exit: 0, output };
    };
}

async function cached(tags: readonly string[] = []): Promise<{
    readonly cache: Cache;
    readonly on: Disk;
    readonly runner: Runner;
    readonly tart: Tart;
}> {
    const on = await disk();
    const cache = new Cache(on.lay(configured('dev'), '{"os":"linux"}', 0o600), tags);
    const [tart, runner] = told(cache.answers);
    tart.reads(on.files);
    return { cache, on, runner, tart };
}

function deleted(runner: Runner): readonly (readonly string[])[] {
    return argsOf(runner).filter(([verb]) => verb === 'delete');
}

describe('pulls', () => {
    test('an image Spwn pulled is known as its own, with what it takes, and goes by its digest', async () => {
        // Given - a cache with no image, from which dev is fetched
        const { runner, tart } = await cached();
        await tart.fetch(context, 'dev', source);

        // When - the images kept are listed, and that one is freed
        const listed = await tart.pulls.list(context);
        const freed = await tart.pulls.free(context, source, unused);

        // Then - it is Spwn's, of its 3 MB, and one delete of that very digest takes it
        expect([listed, freed, deleted(runner), await tart.pulls.list(context)]).toStrictEqual([
            [{ folder: kept, guests: [], ours: true, source, taken: 3 }],
            true,
            [['delete', source]],
            [],
        ]);
    });

    test('an image that was there before Spwn fetched from it is named, and never deleted', async () => {
        // Given - an image pulled by hand, then dev made from it with nothing pulled
        const { cache, runner, tart } = await cached();
        cache.pull();
        await tart.fetch(context, 'dev', source);

        // When - it is asked to go
        const freed = await tart.pulls.free(context, source, unused);

        // Then - it stays, said to be nobody's Spwn can tell
        expect([freed, deleted(runner), await tart.pulls.list(context)]).toStrictEqual([
            false,
            [],
            [{ folder: kept, guests: [], ours: false, source, taken: 3 }],
        ]);
    });

    test('an image whose fetch failed, or that a tag names too, is not said to be Spwn’s', async () => {
        // Given - an image whose clone failed after its pull, and one Spwn pulled that a person tagged since
        const failed = await cached();
        failed.cache.failing();
        await failed.tart.fetch(context, 'dev', source).catch(() => undefined);
        const tagged = await cached([`${repository}:24.04`]);
        await tagged.tart.fetch(context, 'dev', source);

        // When - each is asked to go
        const freed = [
            await failed.tart.pulls.free(context, source, unused),
            await tagged.tart.pulls.free(context, source, unused),
        ];

        // Then - both stay
        expect([freed, deleted(failed.runner), deleted(tagged.runner)]).toStrictEqual([
            [false, false],
            [],
            [],
        ]);
    });

    test('an image taken into use as it is about to go stays', async () => {
        // Given - an image Spwn pulled
        const { runner, tart } = await cached();
        await tart.fetch(context, 'dev', source);

        // When - it is freed while its caller now says something uses it
        const freed = await tart.pulls.free(
            context,
            source,
            async () => await Promise.resolve(false),
        );

        // Then - nothing is deleted
        expect([freed, deleted(runner)]).toStrictEqual([false, []]);
    });

    test('an image whose tag comes, or whose mark goes, as it is about to go stays', async () => {
        // Given - two images Spwn pulled
        const tagged = await cached();
        const unmarked = await cached();
        await tagged.tart.fetch(context, 'dev', source);
        await unmarked.tart.fetch(context, 'dev', source);

        // When - each is freed, one tagged and the other left with no mark once it was read a first time
        const freed = [
            await tagged.tart.pulls.free(context, source, async () => {
                tagged.cache.tag(`${repository}:24.04`);
                return await Promise.resolve(true);
            }),
            await unmarked.tart.pulls.free(context, source, async () => {
                unmarked.cache.unmark();
                return await Promise.resolve(true);
            }),
        ];

        // Then - neither is deleted
        expect([freed, deleted(tagged.runner), deleted(unmarked.runner)]).toStrictEqual([
            [false, false],
            [],
            [],
        ]);
    });

    test('a guest whose disk was made apart shares no image, and one that cannot be read may', async () => {
        // Given - an image Spwn pulled, a guest with a disk of its own, and one with none that can be read
        const { cache, tart } = await cached();
        await tart.fetch(context, 'dev', source);
        cache.beside(['apart', 'unread'], ['apart']);

        // When - the images kept are listed
        const [listed] = await tart.pulls.list(context);

        // Then - the second one alone is said to hold it
        expect(listed?.guests).toStrictEqual(['unread']);
    });

    test('a guest whose disk was made at the instant of the image shares it, older or not', async () => {
        // Given - an image, a guest cloned from it, one made before it and one made after
        const { cache, on, tart } = await cached();
        await tart.fetch(context, 'dev', source);
        cache.beside(['after', 'before', 'clone']);
        const born = new Map([
            [`${folder}/disk.img`, 20n],
            ['vms/vms/after/disk.img', 21n],
            ['vms/vms/before/disk.img', 19n],
            ['vms/vms/clone/disk.img', 20n],
        ]);
        Object.assign(on.files, {
            fileBorn: async (_context: unknown, name: string) =>
                await Promise.resolve(born.get(name)),
        });

        // When - the images are listed, then again once the image's own disk tells nothing
        const [known] = await tart.pulls.list(context);
        born.delete(`${folder}/disk.img`);
        const [untold] = await tart.pulls.list(context);

        // Then - the clone alone, then nobody can say
        expect(known?.guests).toStrictEqual(['clone']);
        expect(untold).toStrictEqual({ folder: kept, ours: true, source, taken: 3 });
    });
});
