import { createHash } from 'node:crypto';

import { progressOf } from '../../../../kernel/call/progress.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import { anImage } from '../../../hypervisor/contract/hypervisor.ts';
import { imagePath } from '../../../machinefile/contract/machinefile.ts';
import type { Built, Deleted, Image, Images as Listed, Updated } from '../../contract/documents.ts';
import type { BuildInput, ImageInput, NoInput, UpdateInput } from '../../contract/inputs.ts';
import {
    buildFailed,
    hostFailed,
    noImage,
    noRecipe,
    running,
    unpinned,
} from '../../contract/modes.ts';
import { built as builtHere, find, imageOf, key, locks, recipeOf, shown } from '../domain/image.ts';
import type { Held, Known, Recipe } from '../domain/image.ts';
import { Fetching } from './fetching.ts';
import type { Library, Recipes, Store } from './gateway/store.ts';

// value: what an image holds when nothing is held.
const empty: Held = { fetched: '', machinefile: '', recipe: '', source: '', system: '' };

// value: the order of Go's strings, by their UTF-8 bytes.
function compared(a: string, b: string): number {
    return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

// value: the refusals of this brick, said as they are.
const own: readonly Mode[] = [running, noImage, noRecipe, unpinned, buildFailed];

// invariant: a refusal of this brick is said as it is; anything else is the host's failure, with its cause.
function said(name: string, error: unknown): FailureError {
    const known = failure(error);
    if (known !== undefined && own.some((mode) => mode.code === known.mode.code)) {
        return known;
    }
    return hostFailed.because(name, error);
}

// value: what a call of the host answers, or the failure it is said as.
async function saying<T>(name: string, asked: Promise<T>): Promise<T> {
    try {
        return await asked;
    } catch (error) {
        throw said(name, error);
    }
}

// value: the digest of a Machinefile as its chain resolves it, key by key in the order of their names: what a bare
// build compares to the digest an image was built from.
export function digest(resolved: ReadonlyMap<string, string>): string {
    const sum = createHash('sha256');
    for (const name of [...resolved.keys()].toSorted(compared)) {
        sum.update(name);
        sum.update(new Uint8Array([0]));
        sum.update(resolved.get(name) ?? '');
        sum.update(new Uint8Array([0]));
    }
    return `sha256:${sum.digest('hex')}`;
}

// value: the words of a build, as Go's `strings.Fields` splits them.
function fieldsOf(words: string): readonly string[] {
    return words.split(/\s+/u).filter((word) => word !== '');
}

// value: an image of the Library: its Library name, and the image it makes, as no build has made it yet.
type Shelved = { readonly file: string; readonly image: Known };

// value: the images this build knows, held on this Mac by the store it is handed, the Machinefiles of the project an
// image is built from, and the images of the Library, each built from its file.
export class Images {
    readonly known: readonly Known[];
    readonly store: Store;
    readonly recipes: Recipes | undefined;
    readonly library: Library | undefined;
    readonly #fetching = new Fetching();

    constructor(given: {
        readonly known: readonly Known[];
        readonly library?: Library;
        readonly recipes?: Recipes;
        readonly store: Store;
    }) {
        this.known = given.known;
        this.store = given.store;
        this.recipes = given.recipes;
        this.library = given.library;
    }

    // invariant: an image of the Library is named after the whole last word of its Library name and known by the base
    // its file pins, its system unknown until it is built; one whose name an image fetched or built here already has is
    // that image, never a second one, and of two the Library holds under one name, the first it names is the one
    // (plan amendment 112).
    async #shelved(context: Context, taken: readonly Known[]): Promise<readonly Shelved[]> {
        if (this.library === undefined) {
            return [];
        }
        const shelved: Shelved[] = [];
        const names = new Set(taken.map((one) => one.name));
        for (const file of await saying('the images of the Library', this.library(context))) {
            const name = imageOf(file);
            if (names.has(name)) {
                continue;
            }
            names.add(name);
            const recipe = await this.#recipe(context, file);
            shelved.push({
                file,
                image: { lockdown: false, name, source: recipe.base, system: recipe.system },
            });
        }
        return shelved;
    }

    // value: the file of the Library an image of that name is shelved as, the first that names it, none for an image
    // this build fetches; no file of the Library is read to find it.
    async #shelfFile(context: Context, name: string): Promise<string | undefined> {
        if (this.library === undefined || this.known.some((one) => one.name === name)) {
            return undefined;
        }
        const files = await saying('the images of the Library', this.library(context));
        return files.find((file) => imageOf(file) === name);
    }

    // invariant: the images this Mac may hold are the ones this build fetches, then the ones built here, by their names;
    // an image built here is known by its record alone.
    async #all(context: Context): Promise<readonly Known[]> {
        const built = await saying('the images built here', this.store.built(context));
        return [
            ...this.known,
            ...[...built.keys()]
                .toSorted(compared)
                .map((name) => builtHere(name, built.get(name) ?? empty)),
        ];
    }

    // value: every image this Mac may hold, then the images of the Library no build has made yet, absent.
    async #listed(context: Context): Promise<readonly Known[]> {
        const all = await this.#all(context);
        const shelved = await this.#shelved(context, all);
        return [...all, ...shelved.map((one) => one.image)];
    }

    // invariant: an image this engine is fetching or building for an update is said `fetching` until that ends, whatever
    // its store holds meanwhile; no other image is ever said so (plan amendment 146).
    async #shown(context: Context, image: Known): Promise<Image> {
        const [held, there] = await saying(image.name, this.store.held(context, image.name));
        return this.#fetching.shown(shown(image, held, there));
    }

    async list(context: Context, _input: NoInput): Promise<Listed> {
        const listed: Image[] = [];
        for (const image of await this.#listed(context)) {
            listed.push(await this.#shown(context, image));
        }
        return { images: listed };
    }

    async show(context: Context, input: ImageInput): Promise<Image> {
        return await this.#shown(context, find(await this.#listed(context), input.image));
    }

    // invariant: the image named is known before anything is fetched; one held at the digest this build pins is current
    // and fetched again by nobody, and with no name the images this Mac holds are the ones updated. An image built here
    // is built again, never fetched. An image of the Library named is built from its file, and is current once built
    // from that file as it reads now and held (plan amendment 112). Each image fetched is a step of its own, named
    // `fetch <image>` by the image this build knows, never by the input.
    async update(context: Context, input: UpdateInput): Promise<Updated> {
        if (input.image !== '' && !this.known.some((one) => one.name === input.image)) {
            return await this.#shelf(context, input.image);
        }
        const fetched: string[] = [];
        const current: string[] = [];
        for (const image of this.known) {
            const [held, there] = await saying(image.name, this.store.held(context, image.name));
            const asked = input.image === '' ? there : input.image === image.name;
            if (!asked) {
                continue;
            }
            if (there && held.source === image.source) {
                current.push(image.name);
                continue;
            }
            progressOf(context).step(`fetch ${image.name}`);
            await this.#fetching.during(image.name, async () => {
                await saying(image.name, this.store.fetch(context, image));
            });
            fetched.push(image.name);
        }
        return { current, fetched };
    }

    // invariant: every Machinefile named is read, and its recipe made, before anything is built, so a file that makes
    // no image refuses the whole call with nothing built. Bare, the images built here are read again from the
    // Machinefile each was built from, and one is built again only when its guest is gone or that file changed.
    async build(context: Context, input: BuildInput): Promise<Built> {
        const done: string[] = [];
        const current: string[] = [];
        const held = await saying('the images built here', this.store.built(context));
        const recipes: Recipe[] = [];
        for (const file of fieldsOf(input.machinefile)) {
            const recipe = await this.#recipe(context, file);
            const same = recipes.find((one) => one.name === recipe.name);
            if (same === undefined) {
                recipes.push(recipe);
            } else if (same.machinefile !== file) {
                throw noRecipe.of(
                    `${file}: ${same.machinefile} names the image ${recipe.name} too`,
                );
            }
        }
        if (input.machinefile.trim() === '') {
            for (const name of [...held.keys()].toSorted(compared)) {
                const kept = held.get(name) ?? empty;
                const recipe = await this.#recipe(context, kept.machinefile);
                const [, there] = await saying(name, this.store.held(context, name));
                if (there && kept.recipe === recipe.digest) {
                    current.push(name);
                    continue;
                }
                recipes.push(recipe);
            }
        }
        for (const recipe of recipes) {
            await saying(recipe.name, this.store.build(context, recipe));
            done.push(recipe.name);
        }
        return { built: done, current };
    }

    // invariant: an image of the Library is updated by a build of its file, sealed as every build is; it is current, and
    // built again by nobody, while it is held as that file, read now, builds it. A name the Library holds no image of is
    // `noImage`, and so is one an image built here from another file has: that image is the one `list` and `show` read,
    // never built over from the Library (plan amendment 118, SMOKE-FIX's re-check finding 1).
    // A file of the Library is read for its recipe only when it is the image's own, so one that makes no recipe never
    // refuses the update of another image.
    async #shelf(context: Context, name: string): Promise<Updated> {
        const file = anImage(name) ? await this.#shelfFile(context, name) : undefined;
        const built = await saying('the images built here', this.store.built(context));
        const other = built.get(name)?.machinefile;
        if (file === undefined || (other !== undefined && other !== file)) {
            throw noImage.of(name);
        }
        const recipe = await this.#recipe(context, file);
        const [held, there] = await saying(name, this.store.held(context, name));
        if (there && held.recipe === recipe.digest) {
            return { current: [name], fetched: [] };
        }
        await this.#fetching.during(name, async () => {
            await saying(name, this.store.build(context, recipe));
        });
        return { current: [], fetched: [name] };
    }

    async #recipe(context: Context, file: string): Promise<Recipe> {
        if (this.recipes === undefined) {
            throw noRecipe.of(`${file}: no Machinefile is read here`);
        }
        let declared: ReadonlyMap<string, string>;
        try {
            declared = await this.recipes(context, file);
        } catch (error) {
            throw noRecipe.because(imagePath(file), error);
        }
        return recipeOf(file, declared.get(key), digest(declared));
    }

    // invariant: an image this build fetches says by itself whether a machine made from it is locked down; one built
    // here is locked down as one of its system fetched is, read from its record; any other declares none.
    async locks(context: Context, name: string, purpose?: 'create'): Promise<boolean> {
        const known = this.known.find((one) => one.name === name);
        if (known !== undefined) {
            return known.lockdown;
        }
        const [held, recorded] = await saying(name, this.store.recorded(context, name));
        if (!recorded || held.machinefile === '') {
            if (purpose === 'create') {
                throw noImage.of(`${name}: no completed build establishes a locked login`);
            }
            return false;
        }
        return locks(name, held);
    }

    // invariant: only an image this Mac holds is deleted; its guest goes first, then its record.
    async delete(context: Context, input: ImageInput): Promise<Deleted> {
        const image = find(await this.#all(context), input.image);
        const [, there] = await saying(image.name, this.store.held(context, image.name));
        if (!there) {
            throw noImage.of(image.name);
        }
        await saying(image.name, this.store.delete(context, image.name));
        return { name: image.name };
    }
}
