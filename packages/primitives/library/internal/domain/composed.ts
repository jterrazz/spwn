import { named, resolved } from './name.ts';

// value: what gives a key of a Machinefile: its value, as JSON, and the file that says it.
type Given = { readonly document: string; readonly file: string };

type Givens = ReadonlyMap<string, Given>;

// value: what a file may ask of Spwn, in the words of the contract of scopes (packages/core/machine/scope).
export const scopes: ReadonlyMap<string, string> = new Map([
    ['machines:view', 'it looks at the machines'],
    ['machines:use', 'it also starts and stops them, and runs commands in them'],
    ['machines:manage', 'it also creates, changes and deletes them'],
]);

function entriesIn(value: unknown): ReadonlyMap<string, unknown> {
    return new Map(typeof value === 'object' && value !== null ? Object.entries(value) : []);
}

const wordOf = (value: unknown): string =>
    typeof value === 'string' || typeof value === 'number' ? String(value) : JSON.stringify(value);

// value: a name whole, as the file that gives it reads it; any other word as it is written.
function wholeIn(file: string, written: string): string {
    try {
        return resolved(named(written), named(file).source).toString();
    } catch {
        return written;
    }
}

// value: one item of a list: its name whole, then its version, or the manager that gives it.
function itemOf(file: string, one: unknown): string {
    const said = entriesIn(one);
    const [name, version] = [said.get('name'), said.get('version')];
    if (typeof name === 'string') {
        return [wholeIn(file, name), ...(version === undefined ? [] : [wordOf(version)])].join(' ');
    }
    const [first] = said;
    return first === undefined ? wholeIn(file, wordOf(one)) : `${wordOf(first[1])} by ${first[0]}`;
}

const sizes: Readonly<Record<string, string>> = {
    cpus: 'processors',
    disk: 'of disk',
    memory: 'of memory',
};

// value: what each key of a Machinefile comes to, in words; none when the file says nothing of it.
const readings: readonly (readonly [
    title: string,
    key: string,
    says: (value: unknown, file: string) => readonly string[],
])[] = [
    ['Image', 'image', (value, file) => [wholeIn(file, wordOf(value))]],
    [
        'Size',
        'size',
        (value) =>
            [...entriesIn(value)].map(([key, much]) => `${wordOf(much)} ${sizes[key] ?? key}`),
    ],
    [
        'What it may ask of Spwn',
        'spwn',
        (value) => {
            const asked = entriesIn(value).get('scopes');
            return (Array.isArray(asked) ? asked : []).map((one: unknown) => {
                const word = wordOf(one);
                return scopes.get(word) ?? word;
            });
        },
    ],
    ['Protected from deletion', 'protected', (value) => (value === true ? ['yes'] : ['no'])],
    ['Packs', 'packs', (value, file) => listIn(value).map((one) => itemOf(file, one))],
    ['Plugins', 'plugins', (value, file) => listIn(value).map((one) => itemOf(file, one))],
];

function listIn(value: unknown): readonly unknown[] {
    return Array.isArray(value) ? value : [];
}

// value: what a Machinefile comes to once its bases are read, each part in one sentence that names the file it comes
// from when it is another.
export function composed(name: string, parent: string | undefined, given: Givens): string[] {
    const parts = readings.map(([title, key, says]) => {
        const one = given.get(key);
        const read = one === undefined ? [] : says(JSON.parse(one.document), one.file);
        const from = one === undefined || one.file === name ? '' : `, from ${one.file}`;
        return read.length === 0 ? `${title}: none` : `${title}: ${read.join('; ')}${from}`;
    });
    return [`Base: ${parent === undefined ? 'none' : wholeIn(name, parent)}`, ...parts];
}
