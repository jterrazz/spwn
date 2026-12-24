import { inertOutput, managerText } from './screen.ts';

const most = 65_536;
const lines = 5;
const letters = 600;

// value: a line a shell writes of the words it could not read.
const unread = /: line \d+: `/u;

// value: the fixed start of each quoted text of a script, up to its first variable: a line that starts with one is the
// script's own sentence.
function sentencesOf(script: string): readonly string[] {
    return [...script.matchAll(/["'](?<start>[^"'$`\\%\n]{4,})/gu)]
        .map((found) => found.groups?.start ?? '')
        .filter((start) => start.includes(' '));
}

// value: what a line of the shell's trace starts with: `+`, or the fixed start of the mark the script gave, its first
// letter repeated by a nested command. None when that mark opens with what only the shell knows.
function traceOf(script: string): RegExp | undefined {
    const mark = [
        ...script.matchAll(/\bPS4=(?:"(?<double>[^"]*)|'(?<single>[^']*)|(?<bare>\S*))/gu),
    ]
        .map(({ groups }) => groups?.double ?? groups?.single ?? groups?.bare ?? '')
        .map((given) => /^[^$`\\]*/u.exec(given)?.[0] ?? '');
    if (mark.length === 0) {
        return /^\++ /u;
    }
    const starts = ['+ ', ...mark].map((given) => given.trimEnd());
    if (starts.includes('')) {
        return undefined;
    }
    const escaped = starts.map((start) => {
        const [first = '', ...rest] = Array.from(start).map((letter) => RegExp.escape(letter));
        return `(?:${first})+${rest.join('')}`;
    });
    return new RegExp(`^(?:${escaped.join('|')})(?: |$)`, 'u');
}

function odd(line: string): boolean {
    return line.split("'").length % 2 === 0;
}

// invariant: no line of a trace is told, nor the lines a traced value runs over: those up to its closing quote, and
// after an assignment those up to the next line of the trace. A line that is the script's own sentence always is.
function untraced(
    given: readonly string[],
    script: string,
    own: (line: string) => boolean,
): readonly string[] {
    const trace = traceOf(script);
    let within: '' | 'quote' | 'value' = '';
    return given.filter((line) => {
        if (own(line)) {
            within = '';
            return true;
        }
        const mark = trace?.exec(line)?.[0];
        if (mark !== undefined) {
            const value = /^\S*\s*[A-Za-z_]\w*=|: [A-Za-z_]\w*=/u.test(line.slice(mark.length - 1));
            within = value ? 'value' : odd(line) ? 'quote' : '';
            return false;
        }
        const told = within === '' && trace !== undefined && !unread.test(line);
        if (within === 'quote' && odd(line)) {
            within = '';
        }
        return told;
    });
}

function drawn(some: readonly string[]): string {
    return some.map((line) => inertOutput(line).slice('| '.length)).join('; ');
}

function ending(text: string, room: number): string {
    const all = Array.from(text);
    return all.length > room ? `…${all.slice(1 - room).join('')}` : text;
}

// invariant: the end of what a failed script wrote on its errors: at most five lines and 600 letters, screened whole
// before it is cut, each control letter drawn by its code, and no line its shell wrote of the script itself. The last
// sentence the script wrote itself stays, before the end of what its tools wrote after it.
export function lastSaid(errors: string, script = ''): string {
    const kept = errors.length > most ? errors.slice(-most).replace(/^[^\n]*\n?/u, '') : errors;
    const starts = sentencesOf(script);
    const own = (line: string) => starts.some((start) => line.startsWith(start.trimStart()));
    const all = managerText(kept)
        .split(/\r\n|\n|\r/u)
        .map((line) => line.trim())
        .filter((line) => line !== '');
    const told = untraced(all, script, own);
    const at = told.findLastIndex(own);
    const said = drawn(told.slice(-lines));
    const inside = at >= told.length - lines && Array.from(said).length <= letters;
    if (at === -1 || at === told.length - 1 || inside) {
        return ending(said, letters);
    }
    const sentence = `${drawn(told.slice(at, at + 1))}; `;
    const room = letters - Array.from(sentence).length;
    return room < 2
        ? ending(sentence.slice(0, -2), letters)
        : `${sentence}${ending(drawn(told.slice(at + 1).slice(1 - lines)), room)}`;
}

// value: a failed command's exit with the end of what it answered, its errors or else its output, as `lastSaid` tells
// them; the exit alone when it wrote nothing that can be told.
export function exitSaid(
    ran: { readonly errors?: string; readonly exit: number; readonly output: string },
    script: readonly string[] = [],
): string {
    const whole = script.join('\n');
    const said = lastSaid(ran.errors ?? '', whole) || lastSaid(ran.output, whole);
    const exit = `(exit ${String(ran.exit)})`;
    return said === '' ? exit : `${exit}: ${said}`;
}
