import { thisMac } from '../../../../extension/machine.ts';
import type { Meta } from '../../../../kernel/call/call.ts';
import type { Caller } from '../../../../kernel/call/caller.ts';
import type { Needed, Scoped } from '../../../../kernel/call/opened.ts';
import { spelledOf } from '../../../../kernel/call/spelled.ts';
import { isNamed, typedOf } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Mode } from '../../../../kernel/failure/mode.ts';
import {
    holdsSecret,
    looksOnly,
    macOnly,
    missing,
    notItsOwn,
    onItself,
    reachesHigher,
    scopeMissing,
    shielded,
    unknownAsker,
} from '../../contract/scoped.ts';

// value: a machine as the gate reads it: the creation of the machine that made it, empty when its owner did, its
// creation, its id, its name, the scope it has now, whether nobody can tell now which scope it was given, and whether
// its owner protected it, which a doubt counts as.
export type Stood = {
    readonly by: string;
    readonly creation: string;
    readonly doubted: boolean;
    readonly guarded: boolean;
    readonly id: string;
    readonly name: string;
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

// value: a call a machine asks, as the gate judges it; `met` is told who asks, by its name now, as soon as that is known,
// and `held` keeps the creation each machine it reaches had, for a call that is judged again while it runs.
type Asked = {
    readonly caller: Caller;
    readonly held?: Map<string, string>;
    readonly met?: (asker: Caller) => void;
    readonly meta: Meta;
    readonly raw: string;
};

// value: whether a machine holds a secret of the owner, a doubt saying that it does; and when a secret was given or
// taken back, until what it answers is called.
export type Secrets = {
    readonly changed: (told: () => void) => () => void;
    readonly holds: (context: Context, creation: string) => Promise<boolean>;
};

const order: readonly Needed[] = ['machines:view', 'machines:use', 'machines:manage'];

// invariant: a name typed to confirm is a person's word, and a path of the Mac is the Mac's.
function personal(context: Context, meta: Meta, scope: Scoped, raw: string): boolean {
    const typed = isNamed(context) || typedOf(context) !== '';
    return typed || (scope.here ?? meta.here)?.(raw) === true || scope.owner(raw);
}

// invariant: what a call spares whatever the scope of who asks: the machine itself, every machine it did not make, its
// maker among them, and one its owner protected, in that order, so the refusal says the nearest reason.
function spared(
    { spares }: Scoped,
    met: { readonly asker: Stood; readonly itself: boolean; readonly one: Stood },
    said: string,
): void {
    const { asker, itself, one } = met;
    if (spares.includes('itself') && itself) {
        throw onItself.of(said);
    }
    if (spares.includes('others') && !itself && one.by !== asker.creation) {
        throw notItsOwn.of(said);
    }
    if (spares.includes('protected') && one.guarded) {
        throw shielded.of(said);
    }
}

// invariant: a scope the machine already has is never the one it is told to ask for: what is shut to it all the same is
// the Mac's alone.
function reached(
    said: string,
    {
        asker,
        needs,
        stood,
    }: { readonly asker: Stood; readonly needs: Needed; readonly stood: Stood },
): void {
    if (order.indexOf(stood.scope) < order.indexOf(needs)) {
        throw scopeMissing.of(missing(said, stood.id, needs));
    }
    if (order.indexOf(asker.scope) < order.indexOf(needs)) {
        throw macOnly.of(said);
    }
}

// invariant: each call a machine asks is judged here from what the memory says at that moment, never from what was
// read before, and what is not known refuses. Nothing here opens a call to a machine but the scope its declaration
// says.
export class Gate {
    readonly #scopes: Scopes | undefined;
    readonly #secrets: Secrets;

    constructor(scopes: Scopes | undefined, secrets: Secrets) {
        this.#scopes = scopes;
        this.#secrets = secrets;
    }

    // value: says when anything a judgement reads may be another: a scope, a protection, a machine or a secret.
    changed(told: () => void): () => void {
        const unwatch = [this.#scopes?.changed(told), this.#secrets.changed(told)];
        return () => {
            for (const each of unwatch) {
                each?.();
            }
        };
    }

    // invariant: the name a machine has now, read here whatever name came with it, and none when it cannot be read or
    // the id is another creation's.
    async named(context: Context, { creation, id }: Caller): Promise<Caller> {
        const asker = await this.#scopes?.now(context, id).catch(() => undefined);
        return asker?.creation === creation ? { creation, id, name: asker.name } : { creation, id };
    }

    async judge(context: Context, asked: Asked): Promise<Scoped> {
        const { caller, held, met, meta, raw } = asked;
        const { scope } = meta;
        const said = spelledOf(meta.name);
        if (scope === undefined || scope === 'never' || this.#scopes === undefined) {
            throw macOnly.of(said);
        }
        const stood = await this.#scopes.now(context, caller.id);
        if (stood === undefined || stood.creation !== caller.creation) {
            throw unknownAsker.of(said);
        }
        met?.({ creation: stood.creation, id: caller.id, name: stood.name });
        const shut = looksOnly(context, meta.name);
        const asker: Stood = shut ? { ...stood, scope: 'machines:view' } : stood;
        reached(said, { asker, needs: scope.needs, stood });
        if (personal(context, meta, scope, raw)) {
            throw macOnly.of(`${said}, asked this way`);
        }
        for (const name of scope.on(raw)) {
            await this.#reaches(context, {
                asker,
                held,
                name,
                said,
                scope,
                scopes: this.#scopes,
            });
        }
        return scope;
    }

    // invariant: the name of the Mac is refused as a name nobody holds, so no answer tells it apart. A machine made again
    // under the name of one a call reached is another machine: that call finds it gone. What a machine holds keeps
    // nothing from that machine itself.
    async #reaches(
        context: Context,
        asked: {
            readonly asker: Stood;
            readonly held: Map<string, string> | undefined;
            readonly name: string;
            readonly said: string;
            readonly scope: Scoped;
            readonly scopes: Scopes;
        },
    ): Promise<void> {
        const { asker, held, name, said, scope, scopes } = asked;
        if (name === thisMac) {
            throw macOnly.of(said);
        }
        const one = await scopes.now(context, name);
        if (one === undefined || (held?.get(name) ?? one.creation) !== one.creation) {
            throw scopes.absent.of(name);
        }
        held?.set(name, one.creation);
        const itself = one.creation === asker.creation;
        spared(scope, { asker, itself, one }, `${said} ${name}`);
        if (!itself) {
            await this.#enters(context, { asker, one, said: `${said} ${name}`, scope });
        }
    }

    async #enters(
        context: Context,
        asked: {
            readonly asker: Stood;
            readonly one: Stood;
            readonly said: string;
            readonly scope: Scoped;
        },
    ): Promise<void> {
        const { asker, one, said, scope } = asked;
        const above = order.indexOf(one.scope) > order.indexOf(asker.scope);
        if (scope.spares.includes('higher') && (one.doubted || above)) {
            throw reachesHigher.of(said);
        }
        if (scope.spares.includes('secret') && (await this.#secrets.holds(context, one.creation))) {
            throw holdsSecret.of(said);
        }
    }
}
