import { ran } from './scripted.ts';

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

// value: whether a file of the store holds words that change nothing it does: a document, or a script of a shell.
export function isWorded(path: string): boolean {
    return /\.(?:sh|yaml|zsh)$/u.test(path);
}

// value: the sum of a file of the store, then the sum of what it does.
export function sumsOf(path: string, text: string): string {
    const does = path.endsWith('.yaml') ? deed(Bun.YAML.parse(text)) : ran(text);
    return `${sum(text)} ${sum(JSON.stringify(does))}`;
}

// value: whether a file is no longer the one whose sums were recorded, and does exactly what that one did.
export function onlyReworded(recorded: string, path: string, text: string): boolean {
    const [file, does] = recorded.split(' ');
    const [now, doesNow] = sumsOf(path, text).split(' ');
    return file !== now && does === doesNow;
}
