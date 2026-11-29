import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

/** What a host asks a call with: the words of its command, answered as the document the call prints. */
export type Ask = (words: string[]) => Promise<unknown>;

const run = promisify(execFile);

/** The asking done by running the program: the same command a person types, with `--json`. */
export function program(binary: string): Ask {
    return async (words) => {
        const { stdout } = await run(binary, [...words, '--json']);
        const document: unknown = JSON.parse(stdout);
        return document;
    };
}
