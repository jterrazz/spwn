import { validating } from '../../../../extension/filed.ts';
import { program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held, notFound } from '../../../../kernel/failure/failure.ts';
import type { Given } from '../../contract/documents.ts';
import { libraryName } from '../../contract/machinefile.ts';
import { noFile, notInLibrary } from '../../contract/modes.ts';
import type { Composition, Size } from '../../contract/showing.ts';
import { guardOf, listedIn, scalarIn, scopesOf, wordOf } from '../domain/composition.ts';
import { parentsOf } from '../domain/machinefile.ts';
import type { Declared } from '../domain/machinefile.ts';
import { chainOf } from './chain.ts';
import type { Files } from './gateway/files.ts';
import type { Pieces } from './gateway/pieces.ts';
import type { Owners } from './planning.ts';
import { Shelf } from './shelf.ts';
import { refusals, worded } from './validating.ts';

// value: a file as the brick that plans it reads it, for who would change it: what gives each key, or why the chain
// cannot be read; every file it reaches, itself, its parents and the pieces it asks; and why it is refused, each in one
// sentence, with the name it is refused for when that is a name nothing holds (`absent`). `parts` reads what the file is
// made of, as a composition shows it.
export type Verdict = {
    readonly absent?: string;
    readonly given?: ReadonlyMap<string, Given>;
    readonly parts?: () => Promise<Parts>;
    readonly reached: readonly string[];
    readonly refused: readonly string[];
    readonly unread?: string;
};

// value: what a file is made of, its chain read, said of no place nor right to write it.
type Parts = Pick<
    Composition,
    'extends' | 'image' | 'others' | 'packs' | 'plugins' | 'protected' | 'scopes' | 'size'
>;

// value: what a composition is read with: the files, who owns each key, the pieces of the Library, and the plan of a
// file for a machine that does not exist, which runs nothing; none when nothing can read one.
export type Read = {
    readonly files: Files;
    readonly owners: Owners;
    readonly pieces?: Pieces | undefined;
    readonly planned?: ((context: Context, file: string) => Promise<unknown>) | undefined;
};

const [image, packs, plugins, size] = ['image', 'packs', 'plugins', 'size'];

export class Showing {
    readonly #read: Read;

    constructor(read: Read) {
        this.#read = read;
    }

    async #chain(
        context: Context,
        file: string,
        names = new Set<string>(),
    ): Promise<ReadonlyMap<string, Given>> {
        const { files, owners } = this.#read;
        return await chainOf(files, context, file, { leafed: owners.leafed, names });
    }

    async #refused(
        context: Context,
        file: string,
        stopped: (error: unknown) => void = () => undefined,
    ): ReturnType<typeof refusals> {
        const { owners, planned } = this.#read;
        const heard = async <Value>(reading: () => Promise<Value>): Promise<Value> => {
            try {
                return await reading();
            } catch (error) {
                stopped(error);
                throw error;
            }
        };
        const read = async (name: string): Promise<Declared> =>
            new Map(
                [...(await this.#chain(context, name))].map(([key, { document }]) => [
                    key,
                    document,
                ]),
            );
        return await refusals(file, owners, {
            plan: async (name) =>
                await heard(async () => await planned?.(validating(context), name)),
            read: async (name) => await heard(async () => await read(name)),
        });
    }

    async judged(context: Context, file: string): Promise<Verdict> {
        const gone: { name?: string } = {};
        const read = await this.#refused(context, file, (error) => {
            const name = absentIn(error);
            Object.assign(gone, name === undefined ? {} : { name });
        });
        const refused = read.map(({ place, says }) => (place === '' ? says : `${place}: ${says}`));
        const absent = gone.name === undefined ? {} : { absent: gone.name };
        const names = new Set<string>();
        try {
            const given = await this.#chain(context, file, names);
            const parts = async (): Promise<Parts> => {
                const own = await this.#own(context, file);
                return await partsRead(file, { given, own }, this.#shelf(context));
            };
            return { ...absent, given, parts, reached: [...names, ...piecesOf(given)], refused };
        } catch (error) {
            return { ...absent, reached: [...names], refused, unread: worded(error) };
        }
    }

    #shelf(context: Context): Shelf {
        return new Shelf(context, this.#read.pieces);
    }

    // invariant: nothing of the file, for a text that reads as no Machinefile; a file nobody gives, or one its source
    // refuses, refuses the call.
    async #own(context: Context, file: string): Promise<Declared> {
        let found: Awaited<ReturnType<Files['read']>>;
        try {
            found = await this.#read.files.read(context, file);
        } catch (error) {
            if (held(error) !== undefined) {
                throw error;
            }
            return new Map();
        }
        if (!found[1]) {
            throw await this.#missing(context, file);
        }
        return found[0];
    }

    // value: why no file answers a name: for one of the Library, in the Library's own words, which say an unknown source
    // from a file its source does not hold.
    async #missing(context: Context, file: string): Promise<Error> {
        try {
            await (libraryName(file) ? this.#read.pieces?.(context, file) : undefined);
        } catch (error) {
            return notInLibrary.because(file, error);
        }
        return noFile.of(file);
    }

    // invariant: a file whose chain cannot be read shows what it says itself.
    async #given(
        context: Context,
        file: string,
        own: Declared,
    ): Promise<ReadonlyMap<string, Given>> {
        try {
            return await this.#chain(context, file);
        } catch {
            const keys = [...own].filter(([key]) => key !== 'extends');
            return new Map(keys.map(([key, document]) => [key, { document, file }]));
        }
    }

    // invariant: a composition asks no machine and runs nothing: each part is said by the file that lists it, and a
    // piece that cannot be read says why beside the others.
    async show(context: Context, file: string): Promise<Composition> {
        const own = await this.#own(context, file);
        const given = await this.#given(context, file, own);
        const shelf = this.#shelf(context);
        const mine = libraryName(file) ? await shelf.find(file) : undefined;
        return {
            file,
            ...(mine === undefined
                ? pathOf(file)
                : { ...(mine.path === undefined ? {} : { path: mine.path }), sum: mine.sum }),
            writable: mine?.writable ?? false,
            summary: mine?.summary ?? '',
            ...(await partsRead(file, { given, own }, shelf)),
            refused: await this.#refused(context, file),
            ...(mine?.writable === true
                ? { change: `${program} library change ${mine.name}` }
                : {}),
        };
    }
}

async function partsRead(
    file: string,
    read: { readonly given: ReadonlyMap<string, Given>; readonly own: Declared },
    shelf: Shelf,
): Promise<Parts> {
    const { listed, others, scalars } = partsOf(read.given);
    return {
        extends: parentsOf(file, read.own),
        ...scalars,
        packs: await shelf.packs(listed.packs),
        plugins: await shelf.plugins(listed.plugins),
        others,
    };
}

// value: the name a read or a plan stopped at because nothing holds it, without what else is said of it; none when it
// stopped for another reason.
function absentIn(error: unknown): string | undefined {
    const failure = held(error);
    if (failure === undefined) {
        return undefined;
    }
    const cause = failure.unwrap();
    const inner = cause === undefined ? undefined : held(cause);
    if (inner !== undefined) {
        return absentIn(inner);
    }
    return failure.mode.type === notFound
        ? /^[^\s:]+?(?=\.?(?:\s|$))/u.exec(failure.subject)?.[0]
        : undefined;
}

function pathOf(file: string): Pick<Composition, 'path'> {
    return file.startsWith('/') ? { path: file } : {};
}

// value: the pieces of the Library a file asks, by their names: its image, its packs and its plugins.
function piecesOf(given: ReadonlyMap<string, Given>): readonly string[] {
    const listed = [packs, plugins].flatMap((key) => listedIn(given.get(key)) ?? []);
    const from = wordOf(given.get(image));
    return [...listed, ...(from === undefined ? [] : [from])].map(({ name }) => name);
}

// value: the parts of a file a person asks for first, each beside the file that gives it, and every other key; one
// whose document is not of its form is among those.
function partsOf(given: ReadonlyMap<string, Given>) {
    const [from, asked] = [wordOf(given.get(image)), sizeOf(given.get(size))];
    const [inPacks, inPlugins] = [listedIn(given.get(packs)), listedIn(given.get(plugins))];
    const [scopes, guard] = [scopesOf(given.get('spwn')), guardOf(given.get('protected'))];
    const read = new Map<string, unknown>([
        [image, from],
        [packs, inPacks],
        [plugins, inPlugins],
        [size, asked],
        ['spwn', scopes],
        ['protected', guard],
    ]);
    return {
        listed: { packs: inPacks ?? [], plugins: inPlugins ?? [] },
        others: [...given].flatMap(([key, one]) =>
            read.get(key) === undefined ? [{ key, from: one.file }] : [],
        ),
        scalars: {
            ...(from && { image: from }),
            ...(asked && { size: asked }),
            ...(scopes && { scopes }),
            ...(guard && { protected: guard }),
        },
    };
}

function sizeOf(given: Given | undefined): Size | undefined {
    const [cpus, memory, disk] = ['cpus', 'memory', 'disk'].map((key) => scalarIn(given, key));
    if (given === undefined || [cpus, memory, disk].every((one) => one === undefined)) {
        return undefined;
    }
    return {
        ...(typeof cpus === 'number' && Number.isInteger(cpus) ? { cpus } : {}),
        ...(memory === undefined ? {} : { memory: String(memory) }),
        ...(disk === undefined ? {} : { disk: String(disk) }),
        from: given.file,
    };
}
