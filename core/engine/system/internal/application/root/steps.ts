import { shownWords } from '../../../../../kernel/secret/address.ts';
import { givenPrivately, mostInput, sameInput } from '../../../../../kernel/secret/value.ts';
import { rootRefused } from '../../../contract/errors.ts';
import type { Command } from '../../../contract/local.ts';
import type { Admin } from '../../../contract/root.ts';

// value: the program a host reaches root by, at the path macOS ships it, never one found on a path.
export const program = '/usr/bin/sudo';

// value: the programs that reach root by themselves, which only an admin step runs, and only through this port.
const escalating = ['sudo', 'doas', 'pkexec', 'su', 'osascript'] as const;

// value: the last name of a path, as Go's `path.Base` says it: the name after its last `/`, trailing ones dropped; `/`
// for a path of slashes alone, and `.` for nothing.
function base(name: string): string {
    if (name === '') {
        return '.';
    }
    const trimmed = name.replace(/\/+$/u, '');
    return trimmed === '' ? '/' : trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

// invariant: a program is judged by its last name, so a path to one of them is one of them.
export function escalates(name: string): boolean {
    return (escalating as readonly string[]).includes(base(name));
}

// value: macOS's own sandbox, at the path macOS ships it, never one found on a path.
const sandbox = '/usr/bin/sandbox-exec';

// value: the programs that hand work to one started outside the sandbox, by launchd or by Launch Services, which a
// confined script never starts.
const handing = ['launchctl', 'open'] as const;

// value: the profile a script runs under on a Mac. Everything is allowed but the ways to root or to a password dialog:
// starting a program that reaches root by itself, by any path whose last name is one of them; asking the authorization
// daemon of macOS for a right, which is what draws its dialog, from any program; and handing work to a program outside
// the sandbox, by starting launchctl or open, by an Apple event or through Launch Services.
const profile = [
    '(version 1)',
    '(allow default)',
    `(deny process-exec* (regex #"/(${[...escalating, ...handing].join('|')})$"))`,
    '(deny mach-lookup (global-name "com.apple.authd"))',
    '(deny appleevent-send)',
    '(deny lsopen)',
].join('\n');

// invariant: a command confined runs its own words under the sandbox of macOS with that profile, and every program it
// starts inherits it: a script that calls osascript or sudo by itself, at any depth, is refused by the kernel, which no
// reading of its words can be.

// value: a command's words, run under the sandbox of macOS with the profile.
export function confined(words: readonly string[]): readonly string[] {
    return [sandbox, '-p', profile, ...words];
}

// invariant: the program an admin step runs is a name by ADR-003's one rule: never empty, never opening with `-`, never
// holding a NUL; a path to it starts at the root, never at the folder it would be run from as root; and the words of
// sudo end their options with `--` before it, so whatever it says is read as the program and its words, never as an
// option of sudo.
export function argv(command: Command, ...options: readonly string[]): readonly string[] {
    const named = command.program;
    const relative = named.includes('/') && !named.startsWith('/');
    if (named === '' || named.startsWith('-') || named.includes('\0') || relative) {
        throw rootRefused.of(named);
    }
    return [...options, '--', named, ...(command.args ?? [])];
}

// value: the guard every confirmed step runs under as root, by its name in the folder of the program that runs the
// child of a plan: the one place of the program that names it.
const guardName = 'spwn-supervise';

// value: the guard's path in a folder the child resolved from its own program.
export function guardIn(folder: string): string {
    return `${folder.replace(/\/+$/u, '')}/${guardName}`;
}

// value: the folders a step named by a bare name is found in, as root: the system's own, never a PATH the engine or
// the owner hands.
export const rootPath = 'PATH=/usr/sbin:/usr/bin:/sbin:/bin';

// invariant: sudo's words, `--`, the guard, `--`, the program resolved from the root, then the step's own words.
export function supervised(guard: string, named: string, command: Command): readonly string[] {
    return ['-n', '--', guard, '--', named, ...(command.args ?? [])];
}

// invariant: every admin step of a plan is a sound name, and is handed no input past the bound, before any is asked for:
// one that is not refuses the plan.
export function sound(steps: readonly Admin[]): void {
    for (const { command } of steps) {
        argv(command);
        if ((command.input?.size() ?? 0) > mostInput) {
            throw rootRefused.of(
                `${command.program}: its input is past the ${String(mostInput)} bytes a command is handed`,
            );
        }
    }
}

function same(one: readonly string[], other: readonly string[]): boolean {
    return one.length === other.length && one.every((word, at) => word === other[at]);
}

// invariant: a command is one of the plan's admin steps when its program and its words are those of one, word for
// word, and it is handed the same input.
export function authorized(steps: readonly Admin[], command: Command): boolean {
    return steps.some(
        (step) =>
            step.command.program === command.program &&
            same(step.command.args ?? [], command.args ?? []) &&
            sameInput(step.command.input, command.input),
    );
}

// value: a word as the owner reads it in a command: as it is when it is plain, quoted when it holds anything else.
const plain = /^[A-Za-z0-9_./=:@+,-]+$/u;

// value: the character Go's `unicode.IsPrint` takes as printable: a letter, a mark, a number, a punctuation, a symbol,
// or the space of ASCII.
const printable = /^[\p{L}\p{M}\p{N}\p{P}\p{S} ]$/u;

const escapes: Readonly<Record<string, string>> = {
    '\u0007': String.raw`\a`,
    '\b': String.raw`\b`,
    '\t': String.raw`\t`,
    '\n': String.raw`\n`,
    '\v': String.raw`\v`,
    '\f': String.raw`\f`,
    '\r': String.raw`\r`,
};

function hex(point: number, width: number): string {
    return point.toString(16).padStart(width, '0');
}

// value: one character as Go's `strconv.Quote` writes it inside its quotes; a half of a pair of UTF-16 that stands
// alone, which Go's UTF-8 never holds, is the character that replaces what cannot be read, as Go reads such bytes.
function escaped(character: string): string {
    const point = character.codePointAt(0) ?? 0;
    if (character === '"' || character === '\\') {
        return `\\${character}`;
    }
    if (point >= 0xd8_00 && point <= 0xdf_ff) {
        return '�';
    }
    if (printable.test(character)) {
        return character;
    }
    const known = escapes[character];
    if (known !== undefined) {
        return known;
    }
    if (point < 0x20 || point === 0x7f) {
        return `\\x${hex(point, 2)}`;
    }
    return point > 0xff_ff ? `\\U${hex(point, 8)}` : `\\u${hex(point, 4)}`;
}

// value: a word quoted as Go's `strconv.Quote` quotes it.
export function quote(word: string): string {
    let quoted = '"';
    for (const character of word) {
        quoted += escaped(character);
    }
    return `${quoted}"`;
}

// value: the exact command of an admin step, word by word, as the question shows it, its input said and never shown.
function shown(command: Command): string {
    const words = shownWords([command.program, ...(command.args ?? [])])
        .map((word) => (plain.test(word) ? word : quote(word)))
        .join(' ');
    return givenPrivately(words, command.input);
}

// value: what a plan is refused with where no face draws the question: that none draws it, then every admin step of
// the plan, its words and its exact command, and never a word of the prompt a face would show.
export function unasked(steps: readonly Admin[]): string {
    const said = steps.map((step) => `${step.does} (${shown(step.command)})`);
    return `no face of Spwn on this Mac draws the question of the rights of an administrator, so none was asked, for this plan: ${said.join('; ')}`;
}

// value: what a plan is refused with in a run nobody watches, as the night's: that nobody is there to give the rights,
// then every admin step of the plan, its words and its exact command; the owner is never asked.
export function unwatched(steps: readonly Admin[]): string {
    const said = steps.map((step) => `${step.does} (${shown(step.command)})`);
    return `nobody watches this run, so nobody is there to give the rights of an administrator and none was asked, for this plan: ${said.join('; ')}`;
}

// value: the words every question of the rights opens with, and the ones it ends with, as sudo hands it to the program
// that asks the owner.
const opening = 'Spwn asks the rights of an administrator for this plan alone, to run ';
const closing = ' Password: ';

// invariant: the program that asks the owner draws a word only when it opens and ends as every question does.
export function asks(word: string): boolean {
    return word.startsWith(opening) && word.endsWith(closing) && !word.includes('\0');
}

// value: the question the owner answers: every admin step of the plan, its words and its exact command, then, asked by
// the child that runs them, the guard each runs under, by its absolute path, once; with sudo's own escapes taken as
// words.
export function question(steps: readonly Admin[], guard?: string): string {
    const said = steps.map((step) => `${step.does} (${shown(step.command)})`);
    const guarded =
        guard === undefined
            ? ''
            : ` Each step runs under Spwn's guard ${plain.test(guard) ? guard : quote(guard)}, which ends the processes a step started and left, at its end or when the plan is interrupted; a service handed to the system is not ended.`;
    return `${opening}${said.join('; ')}.${guarded}${closing}`.replaceAll('%', '%%');
}
