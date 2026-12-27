const written =
    /^(?<core>(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))(?:-(?<early>[\dA-Za-z.-]+))?(?:\+[\dA-Za-z.-]+)?$/u;

const whole = /^\d+$/u;

// value: how two dotted parts stand: numbers by their value, a number before a word, words by their letters.
function parts(one: string, other: string): number {
    const numbers = [one, other].map((part) => whole.test(part));
    if (numbers[0] === true && numbers[1] === true) {
        return Math.sign(Number(one) - Number(other));
    }
    if (numbers[0] !== numbers[1]) {
        return numbers[0] === true ? -1 : 1;
    }
    if (one === other) {
        return 0;
    }
    return one < other ? -1 : 1;
}

function dotted(one: string, other: string): number {
    const [mine, theirs] = [one.split('.'), other.split('.')];
    for (const [at, part] of mine.entries()) {
        const against = theirs[at];
        const order = against === undefined ? 1 : parts(part, against);
        if (order !== 0) {
            return order;
        }
    }
    return mine.length < theirs.length ? -1 : 0;
}

// value: which of two versions was released first, as semver orders them, an early release (`0.2.0-beta.1`) before the
// release it leads to; none when they are one release, or when either was built with no version (`dev`).
export function olderOf(first: string, second: string): 'first' | 'second' | undefined {
    const [one, other] = [written.exec(first)?.groups, written.exec(second)?.groups];
    if (one === undefined || other === undefined) {
        return undefined;
    }
    let order = dotted(one.core ?? '', other.core ?? '');
    if (order === 0) {
        const [early, late] = [one.early, other.early];
        order =
            early === undefined || late === undefined
                ? Number(early === undefined) - Number(late === undefined)
                : dotted(early, late);
    }
    if (order === 0) {
        return undefined;
    }
    return order < 0 ? 'first' : 'second';
}
