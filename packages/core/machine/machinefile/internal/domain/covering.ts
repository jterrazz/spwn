import type { Change } from '../../contract/preview.ts';
import type { Sum } from './machinefile.ts';

// value: a step as a preview keeps it and as a plan is held to it: what the digest sums of it, the plugin it is of, and
// the name it asks a manager for, at the version its plan named.
export type Held = Sum & {
    readonly plugin?: string;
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

// invariant: each thing the plan says that the preview did not, and each step the preview left unread. A machine this
// press made and nothing touched since holds no copy of a person: what an install replaces there came with its image, or
// its manager did not say, and no preview could name it. Nor could one name a source of packages that is silent, which
// is no difference while nothing else is one. Such a sentence (`usual`), told by its kind and never known
// by its words, stays in the plan and is no difference.
export function unsaid(
    seen: Foreseen,
    notices: readonly Said[],
    usual: ReadonlySet<string>,
): readonly Change[] {
    const shown = new Set(seen.notices.map((one) => JSON.stringify([one.key, one.says])));
    const named = ({ key, says }: Said): string => (key === '' ? says : `${key}: ${says}`);
    return [
        ...unreadOf(seen.unknown).map((one) => ({
            about: one.key,
            key: one.key,
            kind: 'unread' as const,
            says: `the preview could not show it: ${named(one)}`,
        })),
        ...notices
            .filter((one) => !usual.has(one.says))
            .filter((one) => !shown.has(JSON.stringify([one.key, one.says])))
            .map((one) => ({
                about: one.key,
                key: one.key,
                kind: 'notice' as const,
                says: `${named(one)}: the preview did not say it`,
            })),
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
    ['what it is handed', (one) => one.input ?? ''],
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

// value: the kind of a step's difference with the previewed one nearest to it, and why. It is of its version alone when
// the previewed step, at the plan's version, is the plan's to the letter.
function reasoned(near: Held, real: Held): readonly [Change['kind'], string] {
    const changed = changedIn(near, real);
    if (changed.length === 0) {
        return ['order', 'the preview showed it once, elsewhere in its order'];
    }
    const was = near.asked?.version;
    const same =
        was !== undefined &&
        plainVersion.test(was) &&
        changedIn(filled(near, real, was), real).length === 0;
    const why = `the preview showed it with a difference in ${changed.join(', ')}`;
    return [same ? 'version' : 'command', why];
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

// value: why a step is added: the preview shows none, or shows it fewer times than the plan holds it.
function addedBy(real: Held, seen: readonly Held[], mark: string): string {
    return shownAt(seen, real, { from: 0, mark }) === -1
        ? 'the preview showed no such step'
        : 'the preview showed no such step once more';
}

// invariant: a step is a change of a previewed one only when the plan holds that one nowhere, so no command added beside
// it reads as a change of it: the nearest is a step of the same plugin and key that nothing of the plan met, which
// opens with the same words or asks the same name. It answers its place, -1 for none.
function nearestOf(real: Held, seen: readonly Held[], met: ReadonlySet<number>): number {
    return seen.findIndex(
        (one, index) =>
            !met.has(index) &&
            one.key === real.key &&
            one.plugin === real.plugin &&
            (headline(one.does) === headline(real.does) ||
                (one.asked !== undefined && one.asked.name === real.asked?.name)),
    );
}

// value: the previewed step Spwn keeps for itself (`record`) that differs from the plan's by the machine alone, the last
// word of its command, which no preview can name. It answers its place, -1 for none.
function recordedOf(real: Held, seen: readonly Held[], met: ReadonlySet<number>): number {
    const act = JSON.stringify(real.run.slice(0, -1));
    return seen.findIndex(
        (one, index) =>
            !met.has(index) &&
            one.key === real.key &&
            one.run[0] === 'record' &&
            JSON.stringify(one.run.slice(0, -1)) === act,
    );
}

// value: why each step of the plan that is none of the preview's is not, in their order. A previewed step is the
// nearest of one of them at most, and first of the one that is it to the letter, out of its order.
function strangenesses(
    strangers: readonly Held[],
    seen: readonly Held[],
    of: { readonly mark: string; readonly met: ReadonlySet<number> },
): readonly Change[] {
    const taken = new Set(of.met);
    const left = (one: Held): readonly Held[] => seen.map((each) => filled(each, one, of.mark));
    const moves = strangers.map((one) => {
        const at = left(one).findIndex(
            (each, index) => !taken.has(index) && changedIn(each, one).length === 0,
        );
        taken.add(at);
        return at;
    });
    return strangers.map((one, index) => {
        const kept = recordedOf(one, seen, taken);
        if (kept !== -1) {
            taken.add(kept);
            const says = `${one.key}: ${headline(one.does)}: shown before the machine existed, and done only by an apply of its own`;
            return { about: one.key, key: one.key, kind: 'notice', says };
        }
        const move = moves[index] ?? -1;
        const at = move === -1 ? nearestOf(one, seen, taken) : move;
        taken.add(at);
        const near = left(one)[at];
        const [kind, why] =
            near === undefined
                ? (['added', addedBy(one, seen, of.mark)] as const)
                : reasoned(near, one);
        const says = `${one.key}: ${headline(one.does)}: ${why}`;
        return { about: one.plugin ?? one.key, key: one.key, kind, says };
    });
}

// invariant: a plan is covered when each of its steps is one of the preview's, to the letter but for the version the
// guest's manager chose, each previewed step met once at most and in the preview's order. A previewed step the plan
// does not hold is no difference, since it does less: it is said as absent.
export function uncovered(
    seen: readonly Held[],
    real: readonly Held[],
    mark: string,
): { readonly absent: readonly string[]; readonly strange: readonly Change[] } {
    const strangers: Held[] = [];
    const met = new Set<number>();
    let from = 0;
    for (const one of real) {
        const at = shownAt(seen, one, { from, mark });
        if (at === -1) {
            strangers.push(one);
        } else {
            met.add(at);
            from = at + 1;
        }
    }
    const strange = strangenesses(strangers, seen, { mark, met });
    const absent = seen
        .filter((_, index) => !met.has(index))
        .map((one) => `${one.key}: ${headline(one.does)}`);
    return { absent, strange };
}

// value: a difference that is no step's nor any key's, alone in its list.
export function changedOf(kind: Change['kind'], about: string, says: string): readonly [Change] {
    return [{ about, key: '', kind, says }];
}

function byName(
    sources: Foreseen['sources'],
): ReadonlyMap<string, { readonly name: string; readonly sums: readonly string[] }> {
    const found = new Map<string, { readonly name: string; readonly sums: readonly string[] }>();
    for (const { digest, kind, name } of sources) {
        const named = `the ${kind} ${name}`;
        const sums = [...(found.get(named)?.sums ?? []), digest].toSorted();
        found.set(named, { name, sums });
    }
    return found;
}

// value: each source that is not the preview's, said by its kind and its name.
export function moved(seen: Foreseen['sources'], real: Foreseen['sources']): readonly Change[] {
    const before = byName(seen);
    const now = byName(real);
    return [...new Map([...before, ...now])].flatMap(([named, { name }]) => {
        const [was, is] = [before.get(named)?.sums, now.get(named)?.sums];
        if (was === undefined) {
            return changedOf('source', name, `${named} was read, and the preview read none`);
        }
        if (is === undefined) {
            return changedOf('source', name, `${named}, which the preview read, was not read`);
        }
        return JSON.stringify(was) === JSON.stringify(is)
            ? []
            : changedOf('source', name, `${named} changed since the preview`);
    });
}
