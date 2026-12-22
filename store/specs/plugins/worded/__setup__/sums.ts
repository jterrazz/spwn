function sum(text: string): string {
    return new Bun.CryptoHasher('sha256').update(text).digest('hex');
}

// value: a document with its keys in one order and without the sentences a person reads: what it does to a machine.
function deed(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(deed);
    }
    if (typeof value !== 'object' || value === null) {
        return value;
    }
    return Object.entries(value)
        .filter(([key]) => key !== 'summary' && key !== 'fix')
        .toSorted(([one], [other]) => (one < other ? -1 : 1))
        .map(([key, held]) => [key, deed(held)]);
}

// value: the sum of a file of the store, then the sum of what it does.
export function sumsOf(text: string): string {
    const does = JSON.stringify(deed(Bun.YAML.parse(text)));
    return `${sum(text)} ${sum(does)}`;
}

// value: whether a file is no longer the one whose sums were recorded, and does exactly what that one did.
export function onlyReworded(recorded: string, text: string): boolean {
    const [file, does] = recorded.split(' ');
    const [now, doesNow] = sumsOf(text).split(' ');
    return file !== now && does === doesNow;
}
