import { read } from './words.ts';
import type { Token } from './words.ts';

const leading = new Set(['!', '{', 'do', 'elif', 'else', 'if', 'then', 'time', 'until', 'while']);

// value: the programs that run the words they are given, by the options of each that take a value.
const flagsOf: ReadonlyMap<string, readonly string[]> = new Map([
    ['command', []],
    ['env', ['-u']],
    ['exec', []],
    ['ionice', ['-c', '-n']],
    ['nice', ['-n']],
    ['nohup', []],
    ['sudo', ['-u']],
    ['timeout', ['-k', '-s']],
    ['xargs', ['-I', '-L', '-P', '-a', '-d', '-n', '-s']],
]);

// value: the words `find` runs on what it finds.
function found(rest: readonly string[]): readonly string[] {
    const at = rest.findIndex((one) => /^-(?:exec|execdir|ok|okdir)$/u.test(one));
    return at === -1 ? [] : rest.slice(at + 1);
}

// value: the words a command hands on to be run, those of the command itself and its own options passed over.
function handed([program = '', ...rest]: readonly string[]): readonly string[] | undefined {
    if (program === 'find') {
        return found(rest);
    }
    // value: `command -v` asks where a program is, and runs none.
    if (program === 'command' && /^-[vV]$/u.test(rest[0] ?? '')) {
        return undefined;
    }
    const valued = flagsOf.get(program);
    if (valued === undefined) {
        return undefined;
    }
    let at = 0;
    while (/^-|^\w+=/u.test(rest[at] ?? '')) {
        at += valued.includes(rest[at] ?? '') ? 2 : 1;
    }
    return rest.slice(program === 'timeout' ? at + 1 : at);
}

// value: whether a command runs the words its function was given.
function passes(
    words: readonly string[],
    functions: ReadonlyMap<string, number | undefined>,
): boolean {
    const shifts = functions.get(words[0] ?? '');
    const run = shifts === undefined ? handed(words) : words.slice(shifts + 1);
    return words[0] === '$@' || (run !== undefined && run.length > 0 && passes(run, functions));
}

// value: a script while its commands are read: where the reading is, the words of the command, how many `case` are open
// and whether a pattern of one is read, and the function being written with the words it took so far.
type Walk = {
    at: number;
    cases: number;
    readonly commands: (readonly string[])[];
    readonly functions: Map<string, number | undefined>;
    pattern: boolean;
    shifts: number;
    readonly tokens: readonly Token[];
    words: string[];
    writing: string;
};

function ended(walk: Walk): void {
    const { commands, functions, words, writing } = walk;
    walk.shifts += words[0] === 'shift' ? 1 : 0;
    if (writing !== '' && passes(words, functions)) {
        functions.set(writing, walk.shifts);
    }
    if (words.length > 0) {
        commands.push(words);
    }
    walk.words = [];
}

function skipped(walk: Walk, holds: (token: Token) => boolean): void {
    for (
        let one = walk.tokens[walk.at];
        one !== undefined && holds(one);
        one = walk.tokens[walk.at]
    ) {
        walk.at++;
    }
}

// value: whether a word where a command starts is one of the shell's own, which is passed over with what it takes.
function started(walk: Walk, text: string): boolean {
    const { at, functions, tokens } = walk;
    if (text === 'case') {
        skipped(walk, (one) => one.text !== 'in');
        walk.pattern = true;
        walk.cases++;
        return true;
    }
    if (text === 'esac') {
        walk.pattern = false;
        walk.cases--;
        return true;
    }
    if (text === 'for') {
        skipped(walk, (one) => one.kind === 'word');
        return true;
    }
    if (tokens[at + 1]?.text === '(' && tokens[at + 2]?.text === ')') {
        functions.set(text, undefined);
        walk.writing = text;
        walk.shifts = 0;
        walk.at += 2;
        return true;
    }
    return leading.has(text) || /^(?:done|fi|\}|\w+=.*)$/su.test(text);
}

function separated(walk: Walk, text: string): void {
    // value: a file a command reads or writes, and the number of the output before it, are no command.
    if (/[<>]/u.test(text)) {
        if (/^\d$/u.test(walk.words.at(-1) ?? '')) {
            walk.words.pop();
        }
        walk.at++;
        return;
    }
    ended(walk);
    walk.pattern = text === ';;' && walk.cases > 0;
}

// value: the simple commands of a script, each as its words, and the names of the functions it writes, each with how
// many words it takes before the command it runs, for one that runs the words it is given.
function commandsOf(tokens: readonly Token[]): Pick<Walk, 'commands' | 'functions'> {
    const walk: Walk = {
        at: 0,
        cases: 0,
        commands: [],
        functions: new Map(),
        pattern: false,
        shifts: 0,
        tokens,
        words: [],
        writing: '',
    };
    for (; walk.at < tokens.length; walk.at++) {
        const { kind, plain, text } = tokens[walk.at] ?? {
            kind: 'operator',
            plain: true,
            text: '\n',
        };
        const starts = kind === 'word' && plain && walk.words.length === 0;
        if (walk.pattern && !(starts && text === 'esac')) {
            walk.pattern = text !== ')';
        } else if (kind === 'operator') {
            separated(walk, text);
        } else if (!(starts && started(walk, text))) {
            walk.words.push(text);
        }
    }
    ended(walk);
    return walk;
}

// value: the name of the program a word calls: one by its own name, by the path of the system, or from the folder of
// the person's commands. A path the script made itself names none.
function nameOf(word: string): string | undefined {
    return /^(?:\/(?:usr\/)?(?:local\/)?s?bin\/|\$bin\/|(?:\$HOME|~)\/\.local\/bin\/)?(?<name>[\w.+[-]+)$/u.exec(
        word,
    )?.groups?.name;
}

const builtins = new Set(
    '. : [ alias break cd command continue eval exec exit export false getopts hash local printf pwd read readonly return set shift test times trap true type ulimit umask unset wait'.split(
        ' ',
    ),
);

type Calls = {
    readonly inside: string[];
    readonly names: Set<string>;
    readonly own: ReadonlyMap<string, number | undefined>;
};

// value: the words a command runs itself, by a function that runs the words it is given or a program that does.
function runBy(words: readonly string[], own: Calls['own']): readonly string[] {
    const [word = ''] = words;
    if (!own.has(word)) {
        return handed(words) ?? [];
    }
    const shifts = own.get(word);
    return shifts === undefined ? [] : words.slice(shifts + 1);
}

// value: the words a command hands to a shell as one text, to be read as a script of its own.
function textsOf([word = '', ...rest]: readonly string[]): readonly string[] {
    const program = nameOf(word) ?? '';
    if (program === 'eval') {
        return [rest.join(' ')];
    }
    if (program === 'trap') {
        return rest.slice(0, 1).filter((one) => one !== '-');
    }
    const at = /^(?:(?:ba|da|z)?sh|su)$/u.test(program) ? rest.indexOf('-c') : -1;
    return at === -1 ? [] : rest.slice(at + 1, at + 2);
}

function called(words: readonly string[], calls: Calls): void {
    const [word = ''] = words;
    const name = calls.own.has(word) ? undefined : nameOf(word);
    if (name !== undefined && !builtins.has(name)) {
        calls.names.add(name);
    }
    calls.inside.push(...textsOf(words));
    const run = runBy(words, calls.own);
    if (run.length > 0) {
        called(run, calls);
    }
}

// value: every program a script calls, itself or in what it writes and hands to a shell, without the words of the shell
// and its own functions.
export function programsOf(script: string, known: Calls['own'] = new Map()): ReadonlySet<string> {
    const { inside, tokens } = read(script);
    const { commands, functions } = commandsOf(tokens);
    const calls: Calls = {
        inside: [...inside],
        names: new Set(),
        own: new Map([...known, ...functions]),
    };
    for (const words of commands) {
        called(words, calls);
    }
    for (const text of calls.inside) {
        for (const name of programsOf(text, calls.own)) {
            calls.names.add(name);
        }
    }
    return calls.names;
}
