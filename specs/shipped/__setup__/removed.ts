import { basename } from 'node:path';

// value: the parts of Bun a program may be built without: `specs/shipped/ahead/removed.txt`, a name a line, after the
// name of the program and a colon when that one alone may lack it.
const listed = new URL('../ahead/removed.txt', import.meta.url);

const said = /^aot: trim: removed (?<part>.+?)(?: \([a-z0-9-]+\))?: /u;

// value: words of Bun's own command line, which no build that takes parts out leaves in a program.
const usage = 'Usage: bun upgrade [flags]';

// value: whether a program holds the whole of Bun, so nothing was taken out of it.
export function whole(bytes: Uint8Array): boolean {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).includes(usage);
}

// value: the name of each part the report of a build says it took out.
export function removed(report: string): readonly string[] {
    return report.split('\n').flatMap((line) => said.exec(line)?.groups?.part ?? []);
}

// invariant: a program built with parts of Bun taken out is passed only when every part taken is one the list holds,
// read by a person as a part Spwn never asks for: Bun takes what it sees no use of, and a use it cannot see would fail
// where the program runs. A report that names no part, as Bun writes when it words it otherwise, passes nothing, nor does
// a program that lacks a part and comes with no report.
export function unlisted(program: string, report: string, list: string): readonly string[] {
    const parts = removed(report);
    if (parts.length === 0) {
        return [
            `refused: the report of ${program} names no part taken out, so what it lacks is unknown`,
        ];
    }
    const known = new Set(list.split('\n').filter((line) => line !== '' && !line.startsWith('#')));
    return [...new Set(parts)]
        .filter((part) => !known.has(part) && !known.has(`${basename(program)}: ${part}`))
        .map(
            (part) =>
                `refused: ${program} was built without ${part}, which specs/shipped/ahead/removed.txt does not list`,
        );
}

export async function lacking(program: string, report: string): Promise<readonly string[]> {
    return unlisted(program, report, await Bun.file(listed).text());
}
