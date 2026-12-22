import { inertOutput, managerText } from '../../../../kernel/secret/screen.ts';

const most = 65_536;
const lines = 5;
const letters = 600;

// value: whether a line is one a shell writes of the script it runs, a trace or the words it could not read, never a
// line the script wrote for a person.
function echoes(line: string): boolean {
    return /^\++ /u.test(line) || /: line \d+: `/u.test(line);
}

// invariant: the end of what a failed script wrote on its errors: at most five lines and 600 letters, screened whole
// before it is cut, each control letter drawn by its code, and no line its shell wrote of the script itself.
export function lastSaid(errors: string): string {
    const kept = errors.length > most ? errors.slice(-most).replace(/^[^\n]*\n?/u, '') : errors;
    const said = managerText(kept)
        .split(/\r\n|\n|\r/u)
        .map((line) => line.trim())
        .filter((line) => line !== '' && !echoes(line))
        .slice(-lines)
        .map((line) => inertOutput(line).slice('| '.length))
        .join('; ');
    const end = Array.from(said);
    return end.length > letters ? `…${end.slice(1 - letters).join('')}` : said;
}
