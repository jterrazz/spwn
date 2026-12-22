import type { Sum } from './machinefile.ts';

// value: a step as a preview keeps it and as a plan is held to it: what the digest sums of it, and the name it asks a
// manager for, at the version its plan named.
export type Held = Sum & {
    readonly asked?: { readonly name: string; readonly version?: string; readonly way: string };
};

// value: what a preview keeps of a file: its steps in order, and its sources, each by its kind and name with its sums.
export type Foreseen = {
    readonly sources: readonly {
        readonly digest: string;
        readonly kind: string;
        readonly name: string;
    }[];
    readonly steps: readonly Held[];
    readonly notices: readonly Said[];
    readonly unknown: readonly (Said & { readonly kind: string })[];
};

type Said = { readonly key: string; readonly says: string };

// value: the kinds of what only the machine can say that leave a step unread: what an address serves, what a command
// answers, and what a key plans there. Of any other kind, the steps are shown whole.
const unread: ReadonlySet<string> = new Set(['command', 'key', 'script']);

// invariant: one rule says both whether one press may be offered and whether its plan can be covered.
export function unreadOf<T extends { readonly kind: string }>(unknown: readonly T[]): readonly T[] {
    return unknown.filter((one) => unread.has(one.kind));
}

// value: each thing the plan says that the preview did not, and each step the preview left unread.
export function unsaid(seen: Foreseen, notices: readonly Said[]): readonly string[] {
    const shown = new Set(seen.notices.map((one) => JSON.stringify([one.key, one.says])));
    const named = ({ key, says }: Said): string => (key === '' ? says : `${key}: ${says}`);
    return [
        ...unreadOf(seen.unknown).map((one) => `the preview could not show it: ${named(one)}`),
        ...notices
            .filter((one) => !shown.has(JSON.stringify([one.key, one.says])))
            .map((one) => `${named(one)}: the preview did not say it`),
    ];
}

// value: a version as a manager writes one: a guest that answers anything else fills nothing.
const plainVersion = /^[0-9A-Za-z][\w.+:~-]*$/u;

// invariant: the one thing of a previewed step the guest fills is the version its own manager chose, and only where the
// preview left it to the guest and the plan asks that very name of that very manager: the previewed words, with that
// version in place of the mark, must then be the plan's to the letter.
function filled(seen: Held, real: Held, mark: string): Held {
    const version = real.asked?.version;
    if (
        seen.asked?.version !== mark ||
        version === undefined ||
        !plainVersion.test(version) ||
        seen.asked.name !== real.asked?.name ||
        seen.asked.way !== real.asked.way
    ) {
        return seen;
    }
    const put = (text: string): string => text.replaceAll(mark, () => version);
    return {
        ...seen,
        does: put(seen.does),
        run: seen.run.map(put),
        ...(seen.files === undefined ? {} : { files: seen.files.map(put) }),
        ...(seen.unknown === undefined ? {} : { unknown: put(seen.unknown) }),
        asked: { ...seen.asked, version },
    };
}

// value: the parts of a step a person consented to, each by the words that say it changed.
const parts: readonly (readonly [string, (one: Held) => unknown])[] = [
    ['its key', (one) => one.key],
    ['its words', (one) => one.does],
    ['whether it runs as administrator', (one) => one.root === true],
    ['whether it takes something back', (one) => one.removes === true],
    ['its command', (one) => one.run],
    ['the files it writes', (one) => one.files ?? []],
    ['what it cannot say it writes', (one) => one.unknown ?? ''],
    ['what it asks its manager for', (one) => one.asked ?? null],
];

function changedIn(seen: Held, real: Held): readonly string[] {
    return parts
        .filter(([, of]) => JSON.stringify(of(seen)) !== JSON.stringify(of(real)))
        .map(([says]) => says);
}

// value: the first line of what a step does: a script carries its whole body in the lines after it, which the plan shows.
function headline(does: string): string {
    return (does.split('\n')[0] ?? '').replace(/:$/u, '');
}

// value: why a step of the plan is none of the preview: what changed of the previewed step nearest to it, the one that
// opens with the same words or asks the same name, or that no step of the preview says it.
function strangeness(real: Held, seen: readonly Held[], mark: string): string {
    const near = seen
        .map((one) => filled(one, real, mark))
        .find(
            (one) =>
                one.key === real.key &&
                (headline(one.does) === headline(real.does) ||
                    (one.asked !== undefined && one.asked.name === real.asked?.name)),
        );
    const changed = near === undefined ? [] : changedIn(near, real);
    const why =
        near === undefined
            ? 'the preview showed no such step'
            : changed.length === 0
              ? 'the preview showed it once, elsewhere in its order'
              : `the preview showed it with a difference in ${changed.join(', ')}`;
    return `${real.key}: ${headline(real.does)}: ${why}`;
}

// value: where the preview shows the very step, from a place of its order on; -1 where it does not.
function shownAt(
    seen: readonly Held[],
    real: Held,
    of: { readonly from: number; readonly mark: string },
): number {
    return seen.findIndex(
        (each, index) =>
            index >= of.from && changedIn(filled(each, real, of.mark), real).length === 0,
    );
}

// invariant: a plan is covered when each of its steps is one of the preview's, to the letter but for the version the
// guest's manager chose, each previewed step met once at most and in the preview's order. A previewed step the plan
// does not hold is no difference, since it does less: it is said as absent.
export function uncovered(
    seen: readonly Held[],
    real: readonly Held[],
    mark: string,
): { readonly absent: readonly string[]; readonly strange: readonly string[] } {
    const strange: string[] = [];
    const met = new Set<number>();
    let from = 0;
    for (const one of real) {
        const at = shownAt(seen, one, { from, mark });
        if (at === -1) {
            strange.push(strangeness(one, seen, mark));
        } else {
            met.add(at);
            from = at + 1;
        }
    }
    const absent = seen
        .filter((_, index) => !met.has(index))
        .map((one) => `${one.key}: ${headline(one.does)}`);
    return { absent, strange };
}

function byName(sources: Foreseen['sources']): ReadonlyMap<string, readonly string[]> {
    const found = new Map<string, readonly string[]>();
    for (const one of sources) {
        const named = `the ${one.kind} ${one.name}`;
        found.set(named, [...(found.get(named) ?? []), one.digest].toSorted());
    }
    return found;
}

// value: each source that is not the preview's, said by its kind and its name.
export function moved(seen: Foreseen['sources'], real: Foreseen['sources']): readonly string[] {
    const before = byName(seen);
    const now = byName(real);
    return [...new Set([...before.keys(), ...now.keys()])].flatMap((name) => {
        const [was, is] = [before.get(name), now.get(name)];
        if (was === undefined) {
            return [`${name} was read, and the preview read none`];
        }
        if (is === undefined) {
            return [`${name}, which the preview read, was not read`];
        }
        return JSON.stringify(was) === JSON.stringify(is)
            ? []
            : [`${name} changed since the preview`];
    });
}
