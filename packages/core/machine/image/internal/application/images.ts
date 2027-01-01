import type { Plan } from '../../../../kernel/call/call.ts';
import { progressOf } from '../../../../kernel/call/progress.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../hypervisor/contract/hypervisor.ts';
import type { Built, Deleted, Image, Images as Listed, Updated } from '../../contract/documents.ts';
import type { ImageInput, NoInput } from '../../contract/inputs.ts';
import { noImage } from '../../contract/modes.ts';
import { built as builtHere, find, imageOf, locks, shown } from '../domain/image.ts';
import type { Held, Known, Recipe } from '../domain/image.ts';
import { asBuilt, besideName, openSaid } from '../domain/way.ts';
import { compared } from './digest.ts';
import { Fetching } from './fetching.ts';
import { Files } from './files.ts';
import type { Library, Recipes, Store } from './gateway/store.ts';
import { going, reading } from './halted.ts';
import { joined, left, marked } from './left.ts';
import { Plans } from './plans.ts';
import { renewed } from './renewed.ts';
import { Bare, saying } from './said.ts';

// value: what an image holds when nothing is held.
const empty: Held = { fetched: '', machinefile: '', recipe: '', source: '', system: '' };

type Asked<Of extends string> = Readonly<Record<Of, string>>;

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
    readonly #files: Files;
    readonly #plans: Plans;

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
        const { known, library, recipes, store } = this;
        this.#files = new Files({ known, library, recipes, store });
        this.#plans = new Plans({ files: this.#files, known, store });
    }

    // invariant: an image of the Library is named after the whole last word of its Library name and known by the base
    // its file pins, its system unknown until it is built; one whose name an image fetched or built here already has is
    // that image, never a second one, and of two the Library holds under one name, the first it names is the one.
    async #shelved(
        context: Context,
        taken: readonly Known[],
        unread: Error[],
    ): Promise<readonly Shelved[]> {
        if (this.library === undefined) {
            return [];
        }
        const shelved: Shelved[] = [];
        const names = new Set(taken.map((one) => one.name));
        const files = await saying(
            'the images of the Library',
            this.library(context, (error) => {
                unread.push(error);
            }),
        );
        for (const file of files) {
            const name = imageOf(file);
            if (names.has(name)) {
                continue;
            }
            names.add(name);
            const recipe = await this.#files.recipe(context, file);
            shelved.push({
                file,
                image: { lockdown: false, name, source: recipe.base, system: recipe.system },
            });
        }
        return shelved;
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

    // value: every image this Mac may hold, then the images of the Library no build has made yet, absent; the failure of
    // each source that cannot be read is added to `unread`.
    async #listed(context: Context, unread: Error[] = []): Promise<readonly Known[]> {
        const all = await this.#all(context);
        const shelved = await this.#shelved(context, all, unread);
        return [...all, ...shelved.map((one) => one.image)];
    }

    // invariant: an image this engine is fetching or building for an update is said `fetching` until that ends, whatever
    // its store holds meanwhile; no other image is ever said so.
    async #shown(context: Context, image: Known): Promise<Image> {
        const [held, there] = await saying(image.name, this.store.held(context, image.name));
        return this.#fetching.shown(openSaid(shown(image, held, there), held));
    }

    async list(context: Context, _input: NoInput): Promise<Listed> {
        const listed: Image[] = [];
        for (const image of await this.#listed(context)) {
            listed.push(await this.#shown(context, image));
        }
        return { images: joined(listed, await left(context, this.store)) };
    }

    // invariant: what is left is read only for a name it can have, so an unknown one is said with no hypervisor there; a
    // source that cannot be read may hold it, so it is named instead.
    async show(context: Context, input: ImageInput): Promise<Image> {
        const unread: Error[] = [];
        const listed = await this.#listed(context, unread);
        const known = listed.some(({ name }) => name === input.image);
        if (!known && !(await this.#leaves(context, input.image))) {
            if (unread[0] !== undefined) {
                await saying(input.image, Promise.reject(unread[0]));
            }
            throw noImage.of(input.image);
        }
        const cut = await left(context, this.store);
        const one = cut.find(({ name }) => name === input.image);
        return one !== undefined && !known
            ? one
            : marked(await this.#shown(context, find(listed, input.image)), cut);
    }

    // value: whether what a cut make left can have a name no image has: one a make is made in, or one a record has.
    async #leaves(context: Context, name: string): Promise<boolean> {
        const [, recorded] = await saying(name, this.store.recorded(context, name));
        return recorded || besideName(name);
    }

    // invariant: bare updates consider only held images. A named update reads just its target.
    // A current pin or recipe is reused. A changed one is replaced once its new copy is whole.
    async update(context: Context, input: Asked<'image'>): Promise<Updated> {
        if (input.image !== '' && !this.known.some((one) => one.name === input.image)) {
            return await this.#shelf(context, input);
        }
        const fetched: string[] = [];
        const current: string[] = [];
        const names = this.known.map((one) => one.name);
        const every = { done: 'updated', made: fetched, names } as const;
        const bare = new Bare(context, input.image === '' ? every : undefined);
        for (const image of this.known) {
            if (input.image !== '' && input.image !== image.name) {
                continue;
            }
            await bare.tried(image.name, async () => {
                const { disk, name, source } = image;
                going(context, name);
                if (input.image === '' && !(await saying(name, this.#kept(context, name)))) {
                    return;
                }
                const make = async (beside: boolean): Promise<void> => {
                    progressOf(context).step(`fetch ${name}`);
                    await this.#fetching.during(context, name, async () => {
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

    async updating(context: Context, input: Asked<'image'>): Promise<Plan> {
        return await this.#plans.updating(context, input.image);
    }

    async building(context: Context, input: Asked<'machinefile'>): Promise<Plan> {
        return await this.#plans.building(context, input.machinefile);
    }

    // invariant: an image deleted between the two halves of its swap is still held, by the copy that takes its name.
    async #kept(context: Context, name: string): Promise<boolean> {
        const [, there] = await this.store.held(context, name);
        return there || (await this.store.settle(context, name));
    }

    // invariant: a build of an image held replaces it once the new one is whole. Of several named, each is judged as
    // its plan judges it before the first is made, so one that would be refused refuses them all with nothing changed.
    async build(context: Context, input: Asked<'machinefile'>): Promise<Built> {
        const done: string[] = [];
        const asked = input.machinefile.trim();
        const ordered = this.#files.ordered(context, input.machinefile, async (one, name) => {
            const [, there] = await this.store.held(one, name);
            return there;
        });
        const { current, recipes } = await reading(context, asked, ordered);
        const names = recipes.map((one) => one.name);
        const named = asked !== '';
        if (named && recipes.length > 1) {
            await reading(context, asked, this.#plans.judged(context, recipes));
        }
        const bare = new Bare(context, { done: 'built', made: done, named, names });
        for (const recipe of recipes) {
            await bare.tried(recipe.name, async () => {
                await saying(recipe.name, this.#built(context, recipe, true));
                done.push(recipe.name);
            });
        }
        bare.ended();
        return { built: done, current };
    }

    // invariant: an image of the Library is updated by a build of its file, sealed as every build is; it is current, and
    // built again by nobody, while it is held as that file, read now, builds it.
    async #shelf(context: Context, { image: name }: Asked<'image'>): Promise<Updated> {
        const recipe = await reading(context, name, this.#files.shelved(context, name));
        const made = await saying(name, this.#built(context, recipe, false));
        return made ? { current: [], fetched: [name] } : { current: [name], fetched: [] };
    }

    // invariant: only an update says an image is being fetched, so a build asked by its file does not.
    async #built(context: Context, recipe: Recipe, again: boolean): Promise<boolean> {
        const { digest: read, name } = recipe;
        const make = async (beside: boolean): Promise<void> => {
            const build = async (): Promise<void> => {
                await this.store.build(context, recipe, beside);
            };
            await (again ? build() : this.#fetching.during(context, name, build));
        };
        const same = (held: Held): boolean => asBuilt(held, read);
        return await renewed(context, this.store, { again, make, name, same });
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

    // value: whether this build fetches or built the image of that name, so knows how its login was set; once a guest
    // is `there`, only the record of a fetch or a build that ended says it is that image.
    async knows(context: Context, name: string, there = false): Promise<boolean> {
        const fetches = this.known.some((one) => one.name === name);
        if (fetches && !there) {
            return true;
        }
        const [held, recorded] = await saying(name, this.store.recorded(context, name));
        return recorded && held.fetched !== '' && (fetches || held.machinefile !== '');
    }

    // invariant: before a person is asked the name, what the delete would refuse is refused, so they are asked once, with
    // the mark of the image they are asked about.
    async judged(context: Context, { image }: Asked<'image'>): Promise<string> {
        const seen = anImage(image)
            ? await saying(image, this.store.judged(context, image))
            : undefined;
        if (seen === undefined) {
            throw noImage.of(image);
        }
        return seen;
    }

    // invariant: what Spwn made under an image's name is deleted by it, a record without its guest included; nothing
    // there is no image, and a guest that may not be Spwn's is refused.
    async delete(context: Context, input: Asked<'image'>): Promise<Deleted> {
        const { image } = input;
        const removed = anImage(image)
            ? await saying(image, this.store.delete(context, image))
            : undefined;
        if (removed === undefined) {
            throw noImage.of(image);
        }
        return { ...removed, name: image };
    }
}
