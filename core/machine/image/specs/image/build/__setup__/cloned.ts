import { background } from '../../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import type { Made } from '../../../../../hypervisor/contract/hypervisor.ts';
import { LeftError } from '../../../../../hypervisor/contract/left.ts';
import { Technology } from '../../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { devGuest, older, pinned } from '../../__setup__/images.ts';
import { engine, held } from '../../__setup__/replaced.ts';
import { said } from './cancelling.ts';

export const asked = background();

// value: how a clone ends once its guest stands: its engine killed with it, or its failure said with the guest left.
export type End = 'killed' | 'left';
// value: whether the guest had been given its identity then.
export type Instant = 'bare' | 'marked';

// value: a technology whose clone of one name puts its guest in place, as tart does, and never ends well.
class Cloning extends Technology {
    readonly placed = Promise.withResolvers<undefined>();
    readonly #at: Instant;
    readonly #bare = new Set<string>();
    #cut: string;
    readonly #end: End;

    constructor({ at, cut, end }: { at: Instant; cut: string; end: End }) {
        super({ disk: 12, identity: 'other', name: 'neighbor' });
        this.#at = at;
        this.#cut = cut;
        this.#end = end;
        this.registry(older, 'macos').registry(pinned, 'macos');
    }

    override async identity(context: Context, name: string) {
        const identity = await super.identity(context, name);
        return this.#bare.has(name) ? '' : identity;
    }

    override async fetch(context: Context, name: string, source: string, purpose?: 'image') {
        const made = await super.fetch(context, name, source, purpose);
        return await this.#cloned(context, name, made);
    }

    override async create(context: Context, name: string, from: string, purpose?: 'image') {
        const made = await super.create(context, name, from, purpose);
        return await this.#cloned(context, name, made);
    }

    override async delete(context: Context, name: string) {
        await super.delete(context, name);
        this.#bare.delete(name);
    }

    async #cloned(context: Context, name: string, made: Made): Promise<Made> {
        if (name !== this.#cut) {
            return made;
        }
        this.#cut = '';
        if (this.#at === 'bare') {
            this.#bare.add(name);
        }
        this.placed.resolve(undefined);
        if (this.#end === 'killed') {
            return await Promise.withResolvers<never>().promise;
        }
        const identity = await this.identity(context, name);
        throw new LeftError(name, { cause: new Error('the clone was cut'), identity });
    }
}

// value: the image a guest is made for.
export function imageOf(guest: string): string {
    return guest === devGuest ? 'dev' : guest.replace('next-', '');
}

// value: the engine after one that died, over the same guests and the same records.
export function followed(
    first: ReturnType<typeof engine>,
    technology: Technology,
    shelf: ReturnType<typeof inProcess>,
) {
    const next = engine(technology, shelf);
    for (const kept of ['made', 'proved'] as const) {
        for (const [guest, one] of first.built[kept]) {
            next.built[kept].set(guest, one);
        }
    }
    return next;
}

// value: an engine over what the clone of that guest left, its image held before when the guest is a copy of it. A
// killed engine is followed by another, over the same guests and the same records.
export async function cloned(given: { at: Instant; cut: string; end: End }) {
    const technology = new Cloning(given);
    const { cut, end } = given;
    const name = imageOf(cut);
    const before = cut.startsWith('next-') ? await held(name, 500, technology) : undefined;
    const shelf = before?.shelf ?? inProcess();
    const first = before ?? engine(technology, shelf);
    const ended = said(first.ask(name));
    await technology.placed.promise;
    if (end === 'left') {
        const [, words] = await ended;
        return { ...first, name, said: words, shelf, technology };
    }
    return { ...followed(first, technology, shelf), name, said: '', shelf, technology };
}

// value: every guest a make clones.
export const guests = [devGuest, 'macos', 'dev', 'next-macos', 'next-dev'] as const;

// value: each of them cut before and after its identity, by a failure and by a kill.
// invariant: an engine that dies there kept no identity, so only a failure said with one leaves a guest proved.
export const cuts = guests.flatMap((cut) =>
    (['bare', 'marked'] as const).flatMap((at) =>
        (['killed', 'left'] as const).map((end) => ({
            at,
            cut,
            end,
            proved: at === 'marked' && end === 'left',
        })),
    ),
);
