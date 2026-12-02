import { brick } from '../call/call.ts';
import type { Meta } from '../call/call.ts';
import { byBytes } from '../call/json.ts';
import { describe } from '../schema/schema.ts';
import type { Shape, Wired } from '../schema/schema.ts';

// value: one call of a channel, as what crosses between two builds: its name, the document it reads and the one it
// answers, the codes it may fail with, whether it asks before it runs and whether it answers again at each change.
export type Call = {
    readonly answers: Shape;
    readonly confirms: boolean;
    readonly fails: readonly string[];
    readonly name: string;
    readonly reads: Shape;
    readonly watches: boolean;
};

// value: one channel as two builds compare it: one family of calls, every document it reads and answers, the
// failures it may answer, the channels it needs, and whether a difference in it refuses the whole link.
export type Description = {
    readonly calls: readonly Call[];
    readonly channel: string;
    readonly guard: boolean;
    readonly needs: readonly string[];
};

// value: the document a value is once its lists and maps are opened.
function opened(document: Wired<unknown>): Wired<unknown> {
    let held = document;
    let { opens } = held.holds();
    while (opens !== undefined) {
        held = opens;
        ({ opens } = held.holds());
    }
    return held;
}

// value: every named document a value holds, however deep, each once, by its name.
function holds(document: Wired<unknown>, held: Set<string>): void {
    const holding = opened(document).holds();
    const { named } = holding;
    if (named !== undefined) {
        if (held.has(named.name)) {
            return;
        }
        held.add(named.name);
    }
    for (const inner of holding.held) {
        holds(inner, held);
    }
}

// invariant: a document's name is its identity, declared once: two documents of one name are two declarations, and
// the program that holds both does not compose, where the oracle told two Go types of one name apart by where each was declared.
function identities(calls: readonly Meta[]): void {
    const declared = new Map<string, object>();
    const walk = (document: Wired<unknown>): void => {
        const holding = document.holds();
        const { named, opens } = holding;
        if (named !== undefined) {
            const first = declared.get(named.name);
            if (first === named) {
                return;
            }
            if (first !== undefined) {
                throw new Error(
                    `channel: the wire holds two documents named \`${named.name}\`: a document's name is its identity, so declare it once and hold that one value`,
                );
            }
            declared.set(named.name, named);
        }
        if (opens !== undefined) {
            walk(opens);
        }
        for (const inner of holding.held) {
            walk(inner);
        }
    };
    for (const meta of calls) {
        walk(meta.reads);
        walk(meta.answers);
    }
}

function sorted(names: Iterable<string>): string[] {
    return [...names].toSorted(byBytes);
}

// invariant: a channel is declared by nobody: one is taken from each family of the calls a program composed, so a
// family a program adds has a channel without a line written. A guard is named by what composes the program; a
// channel needs another when one of its documents holds a document that one other family alone reads or answers: a
// document several families answer is a word they share, owned by none, and a document of the kernel is owned by no
// channel. A closed list lives inside the document that carries it, so every word of the wire is described.
export function of(calls: readonly Meta[], guards: readonly string[]): readonly Description[] {
    identities(calls);
    const families = new Map<string, Meta[]>();
    for (const meta of calls) {
        families.set(brick(meta), [...(families.get(brick(meta)) ?? []), meta]);
    }
    const owners = new Map<string, string[]>();
    for (const [family, metas] of families) {
        for (const document of metas.flatMap((meta) => [meta.reads, meta.answers])) {
            const { named } = opened(document).holds();
            const owned = owners.get(named?.name ?? '') ?? [];
            if (named !== undefined && !named.kernel && !owned.includes(family)) {
                owners.set(named.name, [...owned, family]);
            }
        }
    }
    return sorted(families.keys()).map((family) => {
        const metas = families.get(family) ?? [];
        const held = new Set<string>();
        for (const meta of metas) {
            holds(meta.reads, held);
            holds(meta.answers, held);
        }
        const needs = new Set<string>();
        for (const name of held) {
            const owner = owners.get(name) ?? [];
            if (owner.length === 1 && owner[0] !== family) {
                needs.add(owner[0] ?? '');
            }
        }
        return {
            calls: metas
                .map((meta) => ({
                    answers: describe(meta.answers),
                    confirms: meta.confirms,
                    fails: sorted(meta.errors.map((mode) => mode.code)),
                    name: meta.name,
                    reads: describe(meta.reads),
                    watches: meta.watch,
                }))
                .toSorted((a, b) => byBytes(a.name, b.name)),
            channel: family,
            guard: guards.includes(family),
            needs: sorted(needs),
        };
    });
}
