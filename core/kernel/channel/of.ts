import { brick } from '../call/call.ts';
import type { Meta } from '../call/call.ts';
import { byBytes } from '../call/json.ts';
import { describe } from '../schema/schema.ts';
import type { Named, Shape, Wired } from '../schema/schema.ts';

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

// value: every named document a value holds, however deep, each once, by the declaration it is.
function holds(document: Wired<unknown>, held: Set<Named>): void {
    const holding = opened(document).holds();
    const { named } = holding;
    if (named !== undefined) {
        if (held.has(named)) {
            return;
        }
        held.add(named);
    }
    for (const inner of holding.held) {
        holds(inner, held);
    }
}

// value: every form held inside a value, however deep, each once, the value itself left out unless it holds itself.
function inside(document: Wired<unknown>): readonly Wired<unknown>[] {
    const seen = new Set<Wired<unknown>>();
    const first = document.holds();
    const queue = [...first.held, ...(first.opens === undefined ? [] : [first.opens])];
    for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        if (!seen.has(next)) {
            seen.add(next);
            const { held, opens } = next.holds();
            queue.push(...held, ...(opens === undefined ? [] : [opens]));
        }
    }
    return [...seen];
}

// invariant: a description says a document held again inside itself by its name alone, as the oracle's says `again`
// with the bare name of the Go type, and the wire carries no other name; so a document held inside another of its
// name, declared apart, would be said `again` where it is not, and the program that holds one does not compose.
function apart(calls: readonly Meta[]): void {
    const checked = new Set<Named>();
    for (const document of calls.flatMap((meta) => [meta.reads, meta.answers])) {
        for (const form of [document, ...inside(document)]) {
            const { named } = form.holds();
            if (named !== undefined && !checked.has(named)) {
                checked.add(named);
                const twin = inside(form)
                    .map((one) => one.holds().named)
                    .find((one) => one !== undefined && one !== named && one.name === named.name);
                if (twin !== undefined) {
                    throw new Error(
                        `channel: the wire holds a document named \`${named.name}\` inside another of that name, declared apart: a description would say it again by its name, so name one otherwise`,
                    );
                }
            }
        }
    }
}

function sorted(names: Iterable<string>): string[] {
    return [...names].toSorted(byBytes);
}

// invariant: a channel is declared by nobody: one is taken from each family of the calls a program composed, so a
// family a program adds has a channel without a line written. A guard is named by what composes the program; a
// channel needs another when one of its documents holds a document that one other family alone reads or answers: a
// document several families answer is a word they share, owned by none, and a document of the kernel is owned by no
// channel. A document is told by its declaration, as the oracle tells a Go type by its package and its name, so two
// documents of one name declared apart are two documents. A closed list lives inside the document that carries it, so
// every word of the wire is described.
export function of(calls: readonly Meta[], guards: readonly string[]): readonly Description[] {
    apart(calls);
    const families = new Map<string, Meta[]>();
    for (const meta of calls) {
        families.set(brick(meta), [...(families.get(brick(meta)) ?? []), meta]);
    }
    const owners = new Map<Named, string[]>();
    for (const [family, metas] of families) {
        for (const document of metas.flatMap((meta) => [meta.reads, meta.answers])) {
            const { named } = opened(document).holds();
            if (named === undefined || named.kernel) {
                continue;
            }
            const owned = owners.get(named) ?? [];
            if (!owned.includes(family)) {
                owners.set(named, [...owned, family]);
            }
        }
    }
    return sorted(families.keys()).map((family) => {
        const metas = families.get(family) ?? [];
        const held = new Set<Named>();
        for (const meta of metas) {
            holds(meta.reads, held);
            holds(meta.answers, held);
        }
        const needs = new Set<string>();
        for (const named of held) {
            const owner = owners.get(named) ?? [];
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
