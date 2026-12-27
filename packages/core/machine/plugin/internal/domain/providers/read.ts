// value: the values of one field of the lines `Field: value` a manager printed, in their order.
export function fields(output: string, field: string): readonly string[] {
    const head = `${field}: `;
    return output
        .split('\n')
        .filter((line) => line.startsWith(head))
        .map((line) => line.slice(head.length).trim());
}

export function held(value: unknown): object | undefined {
    return typeof value === 'object' && value !== null ? value : undefined;
}

// value: the one object of JSON a manager printed, read past what it warned of before and after; none when it
// printed none.
export function printed(output: string): object | undefined {
    const [from, to] = [output.indexOf('{'), output.lastIndexOf('}')];
    if (from === -1 || to < from) {
        return undefined;
    }
    try {
        const parsed: unknown = JSON.parse(output.slice(from, to + 1));
        return held(parsed);
    } catch {
        return undefined;
    }
}

export function text(of: object | undefined, key: string): string {
    const value: unknown = of === undefined ? undefined : Reflect.get(of, key);
    return typeof value === 'string' ? value : '';
}

// value: a package as a plan names it: its name, and the version its manager holds it at.
export function exactly(pkg: string, version: string): string {
    return `${pkg} (${version})`;
}

// value: the lines a manager printed that say something, each without the spaces around it.
export function lines(output: string): readonly string[] {
    return output
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
}

// value: what follows a word on each line that starts with it, of what Spwn's own shell printed.
export function said(output: string, word: string): readonly string[] {
    return output
        .split('\n')
        .filter((line) => line.startsWith(`${word} `))
        .map((line) => line.slice(word.length + 1));
}
