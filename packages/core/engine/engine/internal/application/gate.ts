import { thisMac } from '../../../../extension/machine.ts';
import type { Meta } from '../../../../kernel/call/call.ts';
import type { Caller } from '../../../../kernel/call/caller.ts';
import type { Needed, Scoped, Spared } from '../../../../kernel/call/opened.ts';
import { spelledOf } from '../../../../kernel/call/spelled.ts';
import { isNamed, typedOf } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import {
    holdsSecret,
    macOnly,
    onItself,
    reachesHigher,
    scopeMissing,
    shielded,
    unknownAsker,
} from '../../contract/scoped.ts';

// value: a machine as the gate reads it: its creation, its id, the scope it has now, whether nobody can tell now which
// scope it was given, and whether its owner protected it, which a doubt counts as.
export type Stood = {
    readonly creation: string;
    readonly doubted: boolean;
    readonly guarded: boolean;
    readonly id: string;
    readonly scope: Needed;
};

// value: what the machinery tells the gate: what stands for the machine of a name or an id, none when no record names
// it; the refusal of a name nobody holds; and when a scope or a protection was written or withdrawn, until what it
// answers is called.
export type Scopes = {
    readonly absent: Mode;
    readonly changed: (told: () => void) => () => void;
    readonly now: (context: Context, machine: string) => Promise<Stood | undefined>;
};

// value: whether a machine holds a secret of the owner; a doubt says that it does.
export type Holds = (context: Context, creation: string) => Promise<boolean>;

const order: readonly Needed[] = ['machines:view', 'machines:use', 'machines:manage'];

// invariant: a name typed to confirm is a person's word, and a path of the Mac is the Mac's.
function personal(context: Context, meta: Meta, scope: Scoped, raw: string): boolean {
    const typed = isNamed(context) || typedOf(context) !== '';
    return typed || meta.here?.(raw) === true || scope.owner(raw);
}

// invariant: each call a machine asks is judged here from what the memory says at that moment, never from what was
// read before, and what is not known refuses. Nothing here opens a call to a machine but the scope its declaration
// says.
export class Gate {
    readonly #holds: Holds;
    readonly #scopes: Scopes | undefined;

    constructor(scopes: Scopes | undefined, holds: Holds) {
        this.#scopes = scopes;
        this.#holds = holds;
    }

    changed(told: () => void): () => void {
        return this.#scopes?.changed(told) ?? (() => undefined);
    }

    async judge(context: Context, caller: Caller, meta: Meta, raw: string): Promise<Scoped> {
        const { scope } = meta;
        const said = spelledOf(meta.name);
        if (scope === undefined || scope === 'never' || this.#scopes === undefined) {
            throw macOnly.of(said);
        }
        const asker = await this.#scopes.now(context, caller.id);
        if (asker === undefined || asker.creation !== caller.creation) {
            throw unknownAsker.of(said);
        }
        if (order.indexOf(asker.scope) < order.indexOf(scope.needs)) {
            throw scopeMissing.of(`${said}: ${asker.id} needs ${scope.needs}`);
        }
        if (personal(context, meta, scope, raw)) {
            throw macOnly.of(`${said}, asked this way`);
        }
        for (const name of scope.on(raw)) {
            await this.#reaches(context, { asker, name, said, scope, scopes: this.#scopes });
        }
        return scope;
    }

    // invariant: the name of the Mac is refused as a name nobody holds, so no answer tells it apart.
    async #reaches(
        context: Context,
        asked: {
            readonly asker: Stood;
            readonly name: string;
            readonly said: string;
            readonly scope: Scoped;
            readonly scopes: Scopes;
        },
    ): Promise<void> {
        const { asker, name, said, scope, scopes } = asked;
        if (name === thisMac) {
            throw macOnly.of(said);
        }
        const one = await scopes.now(context, name);
        if (one === undefined) {
            throw scopes.absent.of(name);
        }
        const spares = (what: Spared): boolean => scope.spares.includes(what);
        if (spares('itself') && one.creation === asker.creation) {
            throw onItself.of(`${said} ${name}`);
        }
        if (spares('protected') && one.guarded) {
            throw shielded.of(`${said} ${name}`);
        }
        const above = order.indexOf(one.scope) > order.indexOf(asker.scope);
        if (spares('higher') && (one.doubted || above)) {
            throw reachesHigher.of(`${said} ${name}`);
        }
        if (spares('secret') && (await this.#holds(context, one.creation))) {
            throw holdsSecret.of(`${said} ${name}`);
        }
    }
}
