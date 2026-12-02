// value: one test of a `bun test` run that passed, as bun's JUnit report writes it: the file that holds it from the
// root of the repository, its name, and the assertions it made.
export type Case = { readonly assertions: number; readonly file: string; readonly name: string };

const caseOf = /<testcase\b(?<attributes>[^>]*?)(?:\/>|>(?<body>[\s\S]*?)<\/testcase>)/gu;
const attributeOf = /(?<name>\w+)="(?<value>[^"]*)"/gu;
const childOf = /<(?:error|failure|skipped)\b/u;
const entities: Readonly<Record<string, string>> = {
    '&amp;': '&',
    '&apos;': "'",
    '&gt;': '>',
    '&lt;': '<',
    '&quot;': '"',
};

function unescaped(value: string): string {
    return value.replaceAll(/&(?:amp|apos|gt|lt|quot);/gu, (one) => entities[one] ?? one);
}

function attributes(source: string): ReadonlyMap<string, string> {
    return new Map(
        [...source.matchAll(attributeOf)].map((one): [string, string] => [
            one.groups?.name ?? '',
            unescaped(one.groups?.value ?? ''),
        ]),
    );
}

// invariant: a twin is a test that RAN AND PASSED, read from the JUnit report of `bun test` of the zone, never from the
// text of a test file: a case with a child (a failure, an error, a skip, which is what a todo is) is not kept, and a file
// outside the repository is written from its root. The report is bun's, the cases are in the order it ran them.
export function passed(report: string, root: string): readonly Case[] {
    return [...report.matchAll(caseOf)].flatMap((one) => {
        if (childOf.test(one.groups?.body ?? '')) {
            return [];
        }
        const read = attributes(one.groups?.attributes ?? '');
        const file = read.get('file') ?? '';
        return [
            {
                assertions: Number(read.get('assertions') ?? 0),
                file: file.startsWith(`${root}/`) ? file.slice(root.length + 1) : file,
                name: read.get('name') ?? '',
            },
        ];
    });
}

// invariant: the passed tests of a report written on another machine, the macOS VM's, whose files are under that
// machine's clone: each file is written from the zone's folder on, wherever that clone was.
export function passedElsewhere(report: string, zone: string): readonly Case[] {
    return passed(report, '').map((one) => {
        const at = one.file.indexOf(`/${zone}/`);
        return at === -1 ? one : { ...one, file: one.file.slice(at + 1) };
    });
}
