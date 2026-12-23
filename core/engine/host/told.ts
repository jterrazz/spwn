import { createHash } from 'node:crypto';

import { value, withValue } from '../../kernel/confirmation/context.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import type { Step } from '../../kernel/step/step.ts';

// value: what a plan was resolved from, told by the bricks that read it to whoever holds a witness in the context of
// that plan, kept off the API of extensions: none tells or reads any of it, and a plan read with no
// witness tells nothing.
const telling = Symbol('what a plan was resolved from');

// value: the name a guest that does not exist yet is planned under: it holds a character no machine's name nor id may
// hold, so no machine is ever reached by it, and it has no record.
export const unmade = '\u0000a new guest';

// value: the word the engine runs its reads and writes of a guest's home under, as `$0` of their shell.
export const atHome = 'spwn-door';

// value: one source a plan read: a Machinefile of its chain, a pack or a plugin, by its name, and the sum of its bytes.
export type Source = {
    readonly digest: string;
    readonly kind: 'file' | 'pack' | 'plugin';
    readonly name: string;
};

// value: a name a step asks a manager for, by the way it asks it, and the version the plan named it at; none for a
// name asked once its manager is installed.
export type Asked = { readonly name: string; readonly version?: string; readonly way: string };

// value: one plugin of a plan, in its order: what it is, what it requires, the manager that installs it and the names
// it asks of it, whether a step of it runs as root, and the addresses its steps name.
export type Brought = {
    readonly admin: boolean;
    readonly fetches: readonly string[];
    readonly manager: string;
    readonly name: string;
    readonly packages: readonly Asked[];
    readonly requires: readonly string[];
    readonly summary: string;
};

export function summed(bytes: Uint8Array): string {
    return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

// invariant: a source read twice in one plan with other bytes is kept twice, so a plan read across an edit is never
// the plan of one set of sources.
export class Witness {
    readonly #asked = new Map<Step, Asked>();
    readonly #began: () => unknown;
    readonly #owners = new Map<Step, string>();
    readonly #copies = new Set<string>();
    readonly #plugins = new Map<string, Brought>();
    readonly #silences = new Set<string>();
    readonly #sources = new Map<string, Source>();

    // value: a witness, and what hears each step started under it, which nothing does unless it is given.
    constructor(began: () => unknown = () => undefined) {
        this.#began = began;
    }

    source(one: Source): void {
        this.#sources.set(`${one.kind} ${one.name} ${one.digest}`, one);
    }

    plugin(one: Brought): void {
        if (!this.#plugins.has(one.name)) {
            this.#plugins.set(one.name, one);
        }
    }

    step(step: Step, asked: Asked): void {
        this.#asked.set(step, asked);
    }

    // value: the plugin a step of the plan is of, told by that very step.
    owned(step: Step, plugin: string): void {
        this.#owners.set(step, plugin);
    }

    // value: a sentence of the plan about copies Spwn did not install that a step may replace, and nothing else.
    replaces(says: string): void {
        this.#copies.add(says);
    }

    // value: a sentence of the plan about a source of packages that was not asked or did not answer, and nothing else.
    silent(says: string): void {
        this.#silences.add(says);
    }

    // value: a sentence of the plan about what the account's own terminal does not find, and nothing else. A guest that
    // does not exist yet has no such account, so no preview can say it.
    unlooked(says: string): void {
        this.#silences.add(says);
    }

    // value: the sentences that are no difference on a machine nobody used yet, its steps the `same` or not.
    usual(same: boolean): ReadonlySet<string> {
        return new Set([...this.#copies, ...(same ? this.#silences : [])]);
    }

    // value: a step that can replace a copy is about to run, however it ends.
    begins(): void {
        this.#began();
    }

    owner(step: Step): string | undefined {
        return this.#owners.get(step);
    }

    asked(step: Step): Asked | undefined {
        return this.#asked.get(step);
    }

    plugins(): readonly Brought[] {
        return [...this.#plugins.values()];
    }

    sources(): readonly Source[] {
        return [...this.#sources].toSorted(([a], [b]) => (a < b ? -1 : 1)).map(([, one]) => one);
    }
}

export function witnessed(context: Context, witness: Witness): Context {
    return withValue(context, telling, witness);
}

export function witnessOf(context: Context): undefined | Witness {
    const held = value(context, telling);
    return held instanceof Witness ? held : undefined;
}

export function tellSource(
    context: Context,
    kind: Source['kind'],
    name: string,
    bytes: Uint8Array,
): void {
    witnessOf(context)?.source({ digest: summed(bytes), kind, name });
}
