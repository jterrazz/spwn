// value: what React drew each row with last: an element drawn again holds other properties, whatever they say.
function drawnWith(rows: string, name: string): ReadonlyMap<string, unknown> {
    return new Map(
        [...document.querySelectorAll(rows)].map((one) => {
            const key = Object.keys(one).find((each) => each.startsWith('__reactProps$')) ?? '';
            return [one.querySelector(name)?.textContent ?? '', Reflect.get(one, key)];
        }),
    );
}

const painted = async (): Promise<void> => {
    await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                resolve();
            });
        });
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
    await painted();
    return places.map(({ name, rows }, at) => {
        const now = drawnWith(rows, name);
        const drawn = [...now].filter(([row, props]) => before[at]?.get(row) !== props);
        return { drawn: drawn.map(([row]) => row), held: now.size };
    });
}
