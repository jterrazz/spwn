// value: what React drew each row with last: an element drawn again holds other properties, whatever they say.
function drawnWith(rows: string, name: string): ReadonlyMap<string, unknown> {
    return new Map(
        [...document.querySelectorAll(rows)].map((one) => {
            const key = Object.keys(one).find((each) => each.startsWith('__reactProps$')) ?? '';
            return [one.querySelector(name)?.textContent ?? '', Reflect.get(one, key)];
        }),
    );
}

// invariant: React draws in a task of its own, which frames alone can outrun on a busy computer: the browser is
// invariant: idle only once no such task is left.
const painted = async (): Promise<void> => {
    await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                requestIdleCallback(() => {
                    resolve();
                });
            });
        });
    });
};

// value: how long after what is told a row may still be drawn again: well past a read or a wait of a few frames.
const LATE = 300;

const late = async (): Promise<void> => {
    await new Promise<void>((resolve) => {
        setTimeout(resolve, LATE);
    });
};

// value: the rows of a place on the page, and the name each one goes by.
export type Place = { readonly name: string; readonly rows: string };

/** The rows of each place drawn again by what is told, by their names, and how many it holds. */
export async function redrawnBy(
    places: readonly Place[],
    tell: () => Promise<void>,
): Promise<readonly { readonly drawn: readonly string[]; readonly held: number }[]> {
    const before = places.map(({ name, rows }) => drawnWith(rows, name));
    await tell();
    await late();
    await painted();
    return places.map(({ name, rows }, at) => {
        const now = drawnWith(rows, name);
        const drawn = [...now].filter(([row, props]) => before[at]?.get(row) !== props);
        return { drawn: drawn.map(([row]) => row), held: now.size };
    });
}
