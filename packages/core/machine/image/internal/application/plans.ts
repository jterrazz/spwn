import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { imagePath } from '../../../machinefile/contract/machinefile.ts';
import { buildGuestOf, nextGuestOf } from '../domain/image.ts';
import type { Known, Recipe } from '../domain/image.ts';
import { asBuilt } from '../domain/way.ts';
import type { Files } from './files.ts';
import type { Asked, Foretold, Store } from './gateway/store.ts';
import { Bare, saying } from './said.ts';

// value: one image a call would go through, how it is made, why it is already as asked, and the gigabytes a first copy
// may take, none when nothing says it.
type Wanted = {
    readonly asked: Asked;
    readonly current: string;
    readonly disk: number | undefined;
    readonly made: (at: string) => string;
};

function joined(plans: readonly Plan[]): Plan {
    return {
        steps: plans.flatMap(({ steps }) => steps),
        writes: [...new Set(plans.flatMap(({ writes }) => writes))],
    };
}

// value: the room a make takes: a first one says what its image may take, or that nothing says it before its fetch.
function roomed({ room }: Foretold, disk: number | undefined): string {
    if (room === undefined) {
        return disk === undefined ? ', its size known only once fetched' : `, up to ${disk} GB`;
    }
    const left = room.free === undefined ? 'free space unread' : `${room.free} GB free`;
    return `, up to ${room.disk} GB beside the old one, ${left}`;
}

function stepsOf({ asked, current, disk, made }: Wanted, told: Foretold): readonly string[] {
    const { name } = asked;
    const next = nextGuestOf(name);
    const swaps = `Delete the old ${name} and its disk, then give its name to ${next}`;
    const making = {
        beside: [`${made(next)}${roomed(told, disk)}`, swaps],
        first: [`${made(name)}${roomed(told, disk)}`],
        none: told.finishes || !told.held ? [] : [`Leave ${name} as it is: ${current}`],
    } as const;
    return [
        ...(told.asks
            ? [`Ask a person its name first: Spwn cannot tell whether it made the guest ${name}`]
            : []),
        ...(told.finishes
            ? [`Finish the update of ${name} an earlier engine left, its new copy whole`]
            : []),
        ...told.clears.map((guest) => `Delete ${guest}, left by an interrupted build or update`),
        ...making[told.makes],
    ];
}

// value: the name a copy is made under, said only when it is not the image's own.
function under(at: string, name: string): string {
    return at === name ? '' : ` as ${at}`;
}

function guestAt(guest: string): readonly string[] {
    return [`machine.images/${guest}`, `vms/vms/${guest}`];
}

function writesOf({ name, recipe }: Asked, told: Foretold): readonly string[] {
    const next = nextGuestOf(name);
    const bench = buildGuestOf(name);
    const makes = told.makes !== 'none';
    const beside = told.finishes || told.makes === 'beside' || told.clears.includes(next);
    return [
        ...(makes || told.finishes ? guestAt(name) : []),
        ...(beside ? guestAt(next) : []),
        ...(makes && recipe !== undefined ? [`machine.machines/${bench}`, `vms/vms/${bench}`] : []),
    ];
}

function fetching({ disk, name, source }: Known, onlyHeld: boolean): Wanted {
    return {
        asked: { again: false, disk, name, onlyHeld, same: (held) => held.source === source },
        current: 'it is at the digest this build pins',
        disk,
        made: (at) => `Fetch ${name} from ${source}${under(at, name)}`,
    };
}

// value: a build of the recipe; one from the base of an image this build pins may take what that image takes.
function building(recipe: Recipe, again: boolean, known: readonly Known[]): Wanted {
    const { base, digest, name } = recipe;
    const disk = known.find(({ source }) => source === base)?.disk;
    const machinefile = imagePath(recipe.machinefile);
    return {
        asked: { again, name, onlyHeld: false, recipe, same: (held) => asBuilt(held, digest) },
        current: `it is as ${machinefile} builds it`,
        disk,
        made: (at) =>
            `Build ${name} from ${machinefile}${under(at, name)}, in ${buildGuestOf(name)}, starting from ${base}`,
    };
}

// value: what an update or a build would do, read from what this Mac holds and from the Machinefiles alone.
export class Plans {
    readonly #files: Files;
    readonly #known: readonly Known[];
    readonly #store: Store;

    constructor(given: {
        readonly files: Files;
        readonly known: readonly Known[];
        readonly store: Store;
    }) {
        this.#files = given.files;
        this.#known = given.known;
        this.#store = given.store;
    }

    async #one(context: Context, wanted: Wanted): Promise<Plan> {
        const { asked } = wanted;
        const told = await saying(asked.name, this.#store.foretold(context, asked));
        return { steps: stepsOf(wanted, told), writes: writesOf(asked, told) };
    }

    // invariant: a bare call makes the images it can and then fails for the others, so its plan says each refusal beside
    // what would change, and is refused as the call is when nothing would.
    async #every(
        context: Context,
        all: readonly Wanted[],
        done: 'built' | 'updated',
    ): Promise<readonly Plan[]> {
        const names = all.map(({ asked }) => asked.name);
        const bare = new Bare(context, { done, made: [], names });
        const plans: Plan[] = [];
        for (const wanted of all) {
            const { name } = wanted.asked;
            await bare.tried(name, async () => {
                try {
                    plans.push(await this.#one(context, wanted));
                } catch (error) {
                    const why = error instanceof Error ? error.message : String(error);
                    plans.push({ steps: [`Refuse ${name}: ${why}`], writes: [] });
                    throw error;
                }
            });
        }
        if (plans.every(({ writes }) => writes.length === 0)) {
            bare.ended();
        }
        return plans;
    }

    async updating(context: Context, name: string): Promise<Plan> {
        if (name === '') {
            const all = this.#known.map((image) => fetching(image, true));
            const plan = joined(await this.#every(context, all, 'updated'));
            return plan.steps.length > 0
                ? plan
                : { steps: ['Fetch nothing: this Mac holds no image this build pins'], writes: [] };
        }
        const known = this.#known.find((one) => one.name === name);
        return await this.#one(
            context,
            known === undefined
                ? building(await this.#files.shelved(context, name), false, this.#known)
                : fetching(known, false),
        );
    }

    async building(context: Context, words: string): Promise<Plan> {
        const standing = async (asked: Context, name: string): Promise<boolean> =>
            (await this.#store.standing(asked, name)) !== undefined;
        const { current, recipes } = await this.#files.ordered(context, words, standing);
        const left = current.map((name) => ({
            steps: [`Leave ${name} as it is: its Machinefile did not change`],
            writes: [],
        }));
        if (words.trim() === '') {
            const all = recipes.map((recipe) => building(recipe, true, this.#known));
            const plan = joined([...left, ...(await this.#every(context, all, 'built'))]);
            return plan.steps.length > 0
                ? plan
                : { steps: ['Build nothing: no image was built on this Mac'], writes: [] };
        }
        return joined(await this.judged(context, recipes));
    }

    // invariant: each image named is judged as its build would be, in their order, and the first refusal is thrown.
    async judged(context: Context, recipes: readonly Recipe[]): Promise<readonly Plan[]> {
        const plans: Plan[] = [];
        for (const recipe of recipes) {
            plans.push(await this.#one(context, building(recipe, true, this.#known)));
        }
        return plans;
    }
}
