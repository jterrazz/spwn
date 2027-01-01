// value: the machine that made another, as it was then. `gone`: it is deleted, and a machine that has its id now is another.
export type Maker = {
    readonly creation: string;
    readonly gone?: true;
    readonly id: string;
    readonly name: string;
};

type Made = { readonly id: string; readonly maker?: Maker };

// value: an item under the one that made it: how many it made itself, and those above it, nearest first.
export type Nested<T> = {
    readonly above: readonly string[];
    readonly item: T;
    readonly made: number;
};

// value: the maker of an item, when it is listed beside it and is no other: itself, a deleted one, one nobody lists and
// value: an id two items have are none.
function makersOf(items: readonly Made[]): ReadonlyMap<Made, string> {
    const listed = new Map<string, number>();
    for (const { id } of items) {
        listed.set(id, (listed.get(id) ?? 0) + 1);
    }
    return new Map(
        items.flatMap((one) => {
            const { id, maker } = one;
            return maker === undefined ||
                maker.gone === true ||
                maker.id === id ||
                listed.get(maker.id) !== 1
                ? []
                : [[one, maker.id] as const];
        }),
    );
}

// invariant: every item is listed once, whatever its maker says: those whose makers turn in a ring are listed as if
// invariant: nobody made them. With no maker the list is the one given, in its order.
export function nested<T extends Made>(items: readonly T[]): readonly Nested<T>[] {
    const makers = makersOf(items);
    const made = Map.groupBy(
        items.filter((one) => makers.has(one)),
        (one) => makers.get(one) ?? '',
    );
    const under = (root: T): readonly Nested<T>[] => {
        const found: Nested<T>[] = [];
        const waiting: { readonly above: readonly string[]; readonly item: T }[] = [
            { above: [], item: root },
        ];
        for (let next = waiting.pop(); next !== undefined; next = waiting.pop()) {
            const { above, item } = next;
            const own = made.get(item.id) ?? [];
            found.push({ above, item, made: own.length });
            waiting.push(
                ...own.toReversed().map((one) => ({ above: [item.id, ...above], item: one })),
            );
        }
        return found;
    };
    const rooted = new Map(
        items.filter((one) => !makers.has(one)).map((one) => [one, under(one)] as const),
    );
    const reached = new Set([...rooted.values()].flat().map(({ item }) => item));
    return items.flatMap(
        (one) => rooted.get(one) ?? (reached.has(one) ? [] : [{ above: [], item: one, made: 0 }]),
    );
}

// value: what a machine made that is still there, in the order of the list.
export const madeBy = <T extends Made>(items: readonly T[], id: string): readonly T[] =>
    items.filter((one) => one.id !== id && one.maker?.gone !== true && one.maker?.id === id);

// value: how many steps in a machine stands under the one that made it: three levels are told apart, and all deeper ones
// value: stand on the third.
const DEEPEST = 2;
export const stepsOf = (depth: number): number => Math.min(depth, DEEPEST);

// value: who made a machine, when its place in a list does not say it: a deleted one, or one past the last step.
export function makerSaid(maker: Maker | undefined, depth: number): string | undefined {
    if (maker?.gone === true) {
        return `Made by ${maker.name}, deleted`;
    }
    return maker !== undefined && depth > DEEPEST ? `Made by ${maker.name}` : undefined;
}
