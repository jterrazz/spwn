import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Pack, Part, Piece } from '../../contract/showing.ts';
import type { Listed } from '../domain/composition.ts';
import type { Held, Pieces } from './gateway/pieces.ts';
import { worded } from './validating.ts';

function problemOf(found: Held | string, kind: string): string | undefined {
    if (typeof found === 'string') {
        return found;
    }
    return found.kind === kind ? undefined : `it is of kind ${found.kind}, where a ${kind} goes`;
}

// value: the pieces one composition names, each read once.
export class Shelf {
    readonly #context: Context;
    readonly #pieces: Pieces | undefined;
    readonly #read = new Map<string, Promise<Held | string>>();

    constructor(context: Context, pieces: Pieces | undefined) {
        this.#context = context;
        this.#pieces = pieces;
    }

    async #one(name: string): Promise<Held | string> {
        try {
            return (await this.#pieces?.(this.#context, name)) ?? 'no Library is here to read it';
        } catch (error) {
            return worded(error);
        }
    }

    async #held(name: string): Promise<Held | string> {
        const read = this.#read.get(name) ?? this.#one(name);
        this.#read.set(name, read);
        return await read;
    }

    async find(name: string): Promise<Held | undefined> {
        const found = await this.#held(name);
        return typeof found === 'string' ? undefined : found;
    }

    async #piece(name: string): Promise<Piece> {
        const found = await this.find(name);
        return { name, title: found?.title ?? name, source: found?.source ?? '' };
    }

    async #part(one: Listed, kind: string): Promise<Part> {
        const { from, name, via } = one;
        if (via !== undefined) {
            return { name, title: name, source: '', from, via };
        }
        const found = await this.#held(name);
        const problem = problemOf(found, kind);
        const piece = await this.#piece(name);
        return { ...piece, from, ...(problem === undefined ? {} : { problem }) };
    }

    async plugins(items: readonly Listed[]): Promise<readonly Part[]> {
        const parts: Part[] = [];
        for (const one of items) {
            parts.push(await this.#part(one, 'plugin'));
        }
        return parts;
    }

    async packs(items: readonly Listed[]): Promise<readonly Pack[]> {
        const opened: Pack[] = [];
        for (const one of items) {
            const part = await this.#part(one, 'pack');
            const found = part.problem === undefined ? await this.find(one.name) : undefined;
            const inside: Piece[] = [];
            for (const name of found?.names ?? []) {
                inside.push(await this.#piece(name));
            }
            opened.push({ ...part, plugins: inside });
        }
        return opened;
    }
}
