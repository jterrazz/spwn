// value: the two APIs, each a number that is a ceiling of its own and no debt: the extension API's and the plugin API's.
export const apis = [
    { name: 'api', path: 'core/extension/api.txt' },
    { name: 'plugin-api', path: 'core/plugin/api.txt' },
];

// value: the file of the API numbers a ruling raised, one `<api> <number> raised by <citation>` a line.
export const raisedFile = 'specs/architecture/raised.txt';

// invariant: a line of raised.txt names one of the two APIs, the number it rose to, and the plan amendment or the
// DECISIONS section that ruled the rise; any other line is refused with its place.
export function raisesOf(text: string): {
    readonly raised: ReadonlySet<string>;
    readonly refused: readonly string[];
} {
    const raised = new Set<string>();
    const refused: string[] = [];
    const names = new Set(apis.map((one) => one.name));
    for (const [index, line] of text.split('\n').entries()) {
        const read =
            /^(?<api>\S+) (?<number>\d+) raised by .*(?:amendment \d+|DECISIONS ").*$/u.exec(line);
        if (line === '') {
            continue;
        }
        if (read?.groups?.api !== undefined && names.has(read.groups.api)) {
            raised.add(`${read.groups.api} ${read.groups.number ?? ''}`);
        } else {
            refused.push(
                `raised.txt:${String(index + 1)}: \`${line}\` is no \`<api> <number> raised by <amendment or DECISIONS section>\``,
            );
        }
    }
    return { raised, refused };
}

// invariant: an API number rises from the base by one alone, to the number a line of raised.txt names.
export function ruled(name: string, was: number, is: number, raised: ReadonlySet<string>): boolean {
    return is === was + 1 && raised.has(`${name} ${String(is)}`);
}
