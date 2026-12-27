import type { Context } from '../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../hypervisor/contract/hypervisor.ts';
import { imagePath } from '../../../machinefile/contract/machinefile.ts';
import { noImage, noRecipe } from '../../contract/modes.ts';
import { imageOf, key, recipeOf } from '../domain/image.ts';
import type { Known, Recipe } from '../domain/image.ts';
import { asBuilt } from '../domain/way.ts';
import { compared, digest } from './digest.ts';
import type { Library, Recipes, Store } from './gateway/store.ts';
import { fieldsOf, saying } from './said.ts';

// value: the images a build is asked for, in the order they are made, and the ones already as their files say.
type Ordered = { readonly current: readonly string[]; readonly recipes: readonly Recipe[] };

// value: whether this Mac holds an image.
type Standing = (context: Context, name: string) => Promise<boolean>;

// value: the Machinefiles images are built from: those of the project, and those of the Library.
export class Files {
    readonly #known: readonly Known[];
    readonly #library: Library | undefined;
    readonly #recipes: Recipes | undefined;
    readonly #store: Store;

    constructor(given: {
        readonly known: readonly Known[];
        readonly library: Library | undefined;
        readonly recipes: Recipes | undefined;
        readonly store: Store;
    }) {
        this.#known = given.known;
        this.#library = given.library;
        this.#recipes = given.recipes;
        this.#store = given.store;
    }

    async recipe(context: Context, file: string): Promise<Recipe> {
        if (this.#recipes === undefined) {
            throw noRecipe.of(`${imagePath(file)}: no Machinefile is read here`);
        }
        let declared: ReadonlyMap<string, string>;
        try {
            declared = await this.#recipes(context, file);
        } catch (error) {
            throw noRecipe.because(imagePath(file), error);
        }
        return recipeOf(file, declared.get(key), digest(declared));
    }

    // value: the file of the Library an image of that name is shelved as, the first that names it, none for an image
    // this build fetches; no file of the Library is read to find it. A source that cannot be read may hold it, so it is
    // named when no other does.
    async #shelfFile(context: Context, name: string): Promise<string | undefined> {
        if (this.#library === undefined || this.#known.some((one) => one.name === name)) {
            return undefined;
        }
        const unread: Error[] = [];
        const files = await saying(
            'the images of the Library',
            this.#library(context, (error) => {
                unread.push(error);
            }),
        );
        const file = files.find((one) => imageOf(one) === name);
        if (file === undefined && unread[0] !== undefined) {
            await saying(name, Promise.reject(unread[0]));
        }
        return file;
    }

    // invariant: a name the Library holds no image of is `noImage`, and so is one an image built here from another file
    // has: that image is the one `list` and `show` read, never built over from the Library. A file of the Library is
    // read for its recipe only when it is the image's own, so one that makes no recipe never refuses the update of
    // another image.
    async shelved(context: Context, name: string): Promise<Recipe> {
        const file = anImage(name) ? await this.#shelfFile(context, name) : undefined;
        const built = await saying('the images built here', this.#store.built(context));
        const other = built.get(name)?.machinefile;
        if (file === undefined || (other !== undefined && other !== file)) {
            throw noImage.of(name);
        }
        return await this.recipe(context, file);
    }

    // invariant: every Machinefile named is read, and its recipe made, before anything is built, so a file that makes
    // no image refuses the whole call with nothing built. Bare, the images built here are read again from the
    // Machinefile each was built from, and one whose guest is gone or whose file changed is built again.
    async ordered(context: Context, words: string, standing: Standing): Promise<Ordered> {
        const built = await saying('the images built here', this.#store.built(context));
        const recipes: Recipe[] = [];
        for (const file of fieldsOf(words)) {
            const recipe = await this.recipe(context, file);
            const same = recipes.find((one) => one.name === recipe.name);
            if (same === undefined) {
                recipes.push(recipe);
            } else if (same.machinefile !== file) {
                throw noRecipe.of(
                    `${imagePath(file)}: ${imagePath(same.machinefile)} names the image ${recipe.name} too`,
                );
            }
        }
        const current: string[] = [];
        const again = words.trim() === '' ? [...built.keys()].toSorted(compared) : [];
        for (const name of again) {
            const recipe = await this.recipe(context, built.get(name)?.machinefile ?? '');
            const there = await saying(name, standing(context, name));
            const held = built.get(name);
            if (there && held && asBuilt(held, recipe.digest)) {
                current.push(name);
            } else {
                recipes.push(recipe);
            }
        }
        return { current, recipes };
    }
}
