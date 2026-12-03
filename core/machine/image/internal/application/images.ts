import { createHash } from 'node:crypto';

import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import type { FailureError } from '../../../../kernel/failure/failure.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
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
import { built as builtHere, find, key, locks, recipeOf, shown } from '../domain/image.ts';
import type { Held, Known, Recipe } from '../domain/image.ts';
import type { Recipes, Store } from './gateway/store.ts';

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

// value: the images this build knows, held on this Mac by the store it is handed, and the Machinefiles of the project
// an image is built from.
export class Images {
    readonly known: readonly Known[];
    readonly store: Store;
    readonly recipes: Recipes | undefined;

    constructor(given: {
        readonly known: readonly Known[];
        readonly recipes?: Recipes;
        readonly store: Store;
    }) {
        this.known = given.known;
        this.store = given.store;
        this.recipes = given.recipes;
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

    async list(context: Context, _input: NoInput): Promise<Listed> {
        const listed: Image[] = [];
        for (const image of await this.#all(context)) {
            const [held, there] = await saying(image.name, this.store.held(context, image.name));
            listed.push(shown(image, held, there));
        }
        return { images: listed };
    }

    async show(context: Context, input: ImageInput): Promise<Image> {
        const image = find(await this.#all(context), input.image);
        const [held, there] = await saying(image.name, this.store.held(context, image.name));
        return shown(image, held, there);
    }

    // invariant: the image named is known before anything is fetched; one held at the digest this build pins is current
    // and fetched again by nobody, and with no name the images this Mac holds are the ones updated. An image built here
    // is built again, never fetched.
    async update(context: Context, input: UpdateInput): Promise<Updated> {
        if (input.image !== '') {
            find(this.known, input.image);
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
            await saying(image.name, this.store.fetch(context, image));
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

    async #recipe(context: Context, file: string): Promise<Recipe> {
        if (this.recipes === undefined) {
            throw noRecipe.of(`${file}: no Machinefile is read here`);
        }
        let declared: ReadonlyMap<string, string>;
        try {
            declared = await this.recipes(context, file);
        } catch (error) {
            throw noRecipe.because(file, error);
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
        if (!recorded || held.machinefile === '') {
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
