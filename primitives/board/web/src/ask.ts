import { execFileSync } from 'node:child_process';

/** What a host asks a call with: the words of its command, answered as the document the call prints. */
export type Ask = (words: string[]) => unknown;

/** The asking done by running the program: the same command a person types, with `--json`. */
export function program(binary: string): Ask {
    return (words) => {
        const printed = execFileSync(binary, [...words, '--json'], { encoding: 'utf8' });
        const document: unknown = JSON.parse(printed);
        return document;
    };
}
