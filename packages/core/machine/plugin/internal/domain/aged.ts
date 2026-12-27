// value: a version as a manager prints one: its numbers, then what a distribution adds to them, `18.19.1+dfsg-6ubuntu5`
// or `22.19.0_1`. A version before a release, `22.19.0-rc.1` or `22.19.0~rc1`, is none.
const numbered = /^v?(?<numbers>\d+(?:\.\d+){0,2})(?:\+[\w.+~-]*|[_-]\d[\w.+~-]*)?$/u;

function numbersOf(version: string): readonly number[] | undefined {
    return numbered.exec(version)?.groups?.numbers?.split('.').map(Number);
}

// value: whether a whole version is older than another, none for one that cannot be read.
export function older(version: string, oldest: string): boolean | undefined {
    return numbersOf(version)?.length === 3 ? pinnedOlder(version, oldest) : undefined;
}

// invariant: a pin of fewer numbers is the newest of its line, as its manager resolves it: `22` is never older than
// `22.19.0`, which is out, and `22.18` always is.
export function pinnedOlder(pin: string, oldest: string): boolean | undefined {
    const [one, other = []] = [numbersOf(pin), numbersOf(oldest)];
    const at = one?.findIndex((number, index) => number !== other[index]) ?? -1;
    return one === undefined ? undefined : at !== -1 && (one[at] ?? 0) < (other[at] ?? 0);
}
