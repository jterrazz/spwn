// value: a unit the layer check walks: its folder from the root, and the tracked sources it owns, by their path in it.
export type Unit = { readonly name: string; readonly sources: readonly string[] };

const SOURCE = /\.[cm]?[jt]sx?$/u;
const CONFIG = 'studio.config.ts';

// invariant: a source belongs to the deepest unit that holds it. One at the root of its unit, in a hidden folder or
// invariant: among the drafts is asked of no layer: the toolchain walks a unit from its folders, and leaves those out.
export function unitsOf(tracked: readonly string[]): readonly Unit[] {
    const walked = tracked.filter((path) => !/^(?:\.|__drafts__\/)/u.test(path));
    const names = walked
        .filter((path) => path === CONFIG || path.endsWith(`/${CONFIG}`))
        .map((path) => path.slice(0, -CONFIG.length))
        .toSorted((left, right) => right.length - left.length);
    const sources = new Map(names.map((name): [string, string[]] => [name, []]));
    for (const path of walked.filter((one) => SOURCE.test(one))) {
        const owner = names.find((name) => path.startsWith(name)) ?? '';
        const own = path.slice(owner.length);
        if (own.includes('/') && !own.startsWith('.')) {
            sources.get(owner)?.push(own);
        }
    }
    return [...sources]
        .filter(([, own]) => own.length > 0)
        .map(([name, own]) => ({ name: name === '' ? '.' : name.slice(0, -1), sources: own }));
}

/** The folders a unit is walked from: the first of each source's path. */
export function foldersOf(unit: Unit): readonly string[] {
    return [...new Set(unit.sources.map((path) => path.slice(0, path.indexOf('/'))))];
}

/** What the layer check left out of a unit, as one line; undefined when it read every source. */
export function unread(unit: Unit, read: readonly string[]): string | undefined {
    const met = new Set(read);
    const [first, ...others] = unit.sources.filter((path) => !met.has(path));
    if (first === undefined) {
        return;
    }
    const held = unit.sources.length;
    return `${unit.name}: the layer check reads ${held - others.length - 1} of its ${held} sources, not ${first}`;
}
