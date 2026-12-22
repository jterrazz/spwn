import { createHash } from 'node:crypto';

import { progressOf } from '../../../../kernel/call/progress.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../hypervisor/contract/hypervisor.ts';
import { imagePath } from '../../../machinefile/contract/machinefile.ts';
import type { Built, Deleted, Image, Images as Listed, Updated } from '../../contract/documents.ts';
import type { BuildInput, ImageInput, NoInput, UpdateInput } from '../../contract/inputs.ts';
import { noImage, noRecipe } from '../../contract/modes.ts';
import { built as builtHere, find, imageOf, key, locks, recipeOf, shown } from '../domain/image.ts';
import type { Held, Known, Recipe } from '../domain/image.ts';
import { Fetching } from './fetching.ts';
import type { Library, Recipes, Store } from './gateway/store.ts';
import { left } from './left.ts';
import { renewed } from './renewed.ts';
import { Bare, saying } from './said.ts';

// value: what an image holds when nothing is held.
const empty: Held = { fetched: '', machinefile: '', recipe: '', source: '', system: '' };

// value: the order of Go's strings, by their UTF-8 bytes.
function compared(a: string, b: string): number {
    return Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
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
        return { images: [...listed, ...(await left(context, this.store))] };
    }

    async show(context: Context, input: ImageInput): Promise<Image> {
        const cut = await left(context, this.store);
        const one = cut.find(({ name }) => name === input.image);
        return one ?? (await this.#shown(context, find(await this.#listed(context), input.image)));
    }

    // invariant: bare updates consider only held images. A named update reads just its target.
    // A current pin or recipe is reused. A changed one is replaced once its new copy is whole.
    async update(context: Context, input: UpdateInput): Promise<Updated> {
        if (input.image !== '' && !this.known.some((one) => one.name === input.image)) {
            return await this.#shelf(context, input.image);
        }
        const fetched: string[] = [];
        const current: string[] = [];
        const bare = new Bare(context, input.image === '');
        for (const image of this.known) {
            if (input.image !== '' && input.image !== image.name) {
                continue;
            }
            await bare.tried(async () => {
                const { disk, name, source } = image;
                if (input.image === '' && !(await saying(name, this.#kept(context, name)))) {
                    return;
                }
                const make = async (beside: boolean): Promise<void> => {
                    progressOf(context).step(`fetch ${name}`);
                    await this.#fetching.during(name, async () => {
                        await this.store.fetch(context, image, beside);
                    });
                };
                const same = (held: Held): boolean => held.source === source;
                const wanted = { disk, make, name, same };
                const made = await saying(name, renewed(context, this.store, wanted));
                (made ? fetched : current).push(name);
            });
        }
        bare.ended();
        return { current, fetched };
    }

    // invariant: an image deleted between the two halves of its swap is still held, by the copy that takes its name.
    async #kept(context: Context, name: string): Promise<boolean> {
        const [, there] = await this.store.held(context, name);
        return there || (await this.store.settle(context, name));
    }

    // invariant: every Machinefile named is read, and its recipe made, before anything is built, so a file that makes
    // no image refuses the whole call with nothing built. Bare, the images built here are read again from the
    // Machinefile each was built from, and one whose guest is gone or whose file changed is built again. A build of
    // an image held replaces it once the new one is whole.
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
        const bare = new Bare(context, input.machinefile.trim() === '');
        for (const recipe of recipes) {
            await bare.tried(async () => {
                await saying(recipe.name, this.#built(context, recipe, true));
                done.push(recipe.name);
            });
        }
        bare.ended();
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
        const made = await saying(name, this.#built(context, recipe, false));
        return made ? { current: [], fetched: [name] } : { current: [name], fetched: [] };
    }

    // invariant: only an update says an image is being fetched (plan amendment 146), so a build asked by its file does
    // not.
    async #built(context: Context, recipe: Recipe, again: boolean): Promise<boolean> {
        const { digest: read, name } = recipe;
        const make = async (beside: boolean): Promise<void> => {
            const build = async (): Promise<void> => {
                await this.store.build(context, recipe, beside);
            };
            await (again ? build() : this.#fetching.during(name, build));
        };
        const same = (held: Held): boolean => held.recipe === read;
        return await renewed(context, this.store, { again, make, name, same });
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
    async locks(context: Context, name: string): Promise<boolean> {
        const known = this.known.find((one) => one.name === name);
        if (known !== undefined) {
            return known.lockdown;
        }
        const [held, recorded] = await saying(name, this.store.recorded(context, name));
        return recorded && held.machinefile !== '' && locks(name, held);
    }

    // value: whether this build fetched or built the image of that name, so knows how its login was set.
    async knows(context: Context, name: string): Promise<boolean> {
        if (this.known.some((one) => one.name === name)) {
            return true;
        }
        const [held, recorded] = await saying(name, this.store.recorded(context, name));
        return recorded && held.machinefile !== '' && held.fetched !== '';
    }

    // invariant: whatever stands under an image's name is deleted by it, a record without its guest and what an
    // interrupted fetch or build left included; nothing there is no image.
    async delete(context: Context, input: ImageInput): Promise<Deleted> {
        const { image } = input;
        if (!anImage(image) || !(await saying(image, this.store.delete(context, image)))) {
            throw noImage.of(image);
        }
        return { name: image };
    }
}
