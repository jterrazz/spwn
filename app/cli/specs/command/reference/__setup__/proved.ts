// value: the calls the program declares that change something, and a file of the repository by its path from the root.
export type Tree = {
    readonly acts: ReadonlySet<string>;
    readonly read: (path: string) => string | undefined;
};

const page = 'docs/reference/commands.md';
const passing = 'specs/port/stories-passing.txt';
export const elsewhere = 'app/cli/specs/stories/elsewhere.txt';

function lines(tree: Tree, path: string): readonly string[] {
    return (tree.read(path) ?? '').split('\n').filter((line) => line !== '');
}

// value: each command of the reference, by its first words, with the call it asks.
function commands(tree: Tree): ReadonlyMap<string, string> {
    const found = new Map<string, string>();
    for (const line of lines(tree, page)) {
        const [, command = '', call = ''] = line.split('|').map((cell) => cell.trim());
        const words = /^`spwn (?<words>[^`]+)`/u.exec(command)?.groups?.words;
        const name = /^`(?<call>[a-z-]+\.[a-z-]+)`/u.exec(call)?.groups?.call;
        if (words !== undefined && name !== undefined) {
            found.set(words, name);
        }
    }
    return found;
}

function field(of: unknown, name: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, name) : undefined;
}

// value: the command lines a story sees end well, a plan and a help aside, which do nothing.
function done(story: string): readonly string[] {
    const runs = field(Bun.YAML.parse(story), 'runs');
    return (Array.isArray(runs) ? runs : []).flatMap((run: unknown) => {
        const command = field(run, 'command');
        const typed = typeof command === 'string' ? command.split(/\s+/u) : [];
        return field(run, 'exit') === 0 && !typed.includes('--plan') && !typed.includes('--help')
            ? [typed.join(' ')]
            : [];
    });
}

function actsOf(tree: Tree): ReadonlyMap<string, string> {
    return new Map([...commands(tree)].filter(([, call]) => tree.acts.has(call)));
}

// value: the acts a story of the passing list does, by their words.
export function provedHere(tree: Tree): readonly string[] {
    const ran = lines(tree, passing).flatMap((path) => done(tree.read(path) ?? ''));
    const every = [...commands(tree).keys()].toSorted((a, b) => b.length - a.length);
    const asked = new Set(
        ran.map((one) => every.find((words) => one === words || one.startsWith(`${words} `))),
    );
    return [...actsOf(tree).keys()].filter((words) => asked.has(words)).toSorted();
}

type Elsewhere = { readonly path: string; readonly why: string; readonly words: string };

function told(tree: Tree): readonly Elsewhere[] {
    return lines(tree, elsewhere).map((line) => {
        const [words = '', path = '', why = ''] = line.split('|').map((part) => part.trim());
        return { path, why, words };
    });
}

// value: the acts of the reference that no story does and no line places elsewhere.
export function owed(tree: Tree): readonly string[] {
    const settled = new Set([...provedHere(tree), ...told(tree).map((one) => one.words)]);
    return [...actsOf(tree).keys()].filter((words) => !settled.has(words)).toSorted();
}

// invariant: a line stands only for an act no story does, with a reason and a file that asks its call, by its whole name
// or its last word, so it leaves with the story that does it or with the proof it names.
export function stale(tree: Tree): readonly string[] {
    const acts = actsOf(tree);
    const proved = new Set(provedHere(tree));
    return told(tree)
        .filter(({ path, why, words }) => {
            const call = acts.get(words);
            const asks = new RegExp(`\\b${call?.split('.')[1] ?? words}\\b`, 'u');
            return (
                call === undefined ||
                proved.has(words) ||
                why === '' ||
                !asks.test(tree.read(path) ?? '')
            );
        })
        .map(({ path, words }) => `${words} | ${path}`);
}
