import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { realSystem } from '../../../../engine/system/__tests__/environment/installed.ts';
import type { Command, Ran, Runner } from '../../../../engine/system/contract/local.ts';
import type { Program } from './runner.adapter.ts';

// value: the runner of this computer, but for `curl`, which the program handed stands for: every other program, `tar`
// among them, is the computer's own, run as the shipped engine runs it.
export function realBut(curl: Program): Runner {
    const real = realSystem().programs;
    return {
        run: async (context, command) => {
            if (command.program === '/usr/bin/curl' && curl.answers !== undefined) {
                return await curl.answers(command, context);
            }
            return await real.run(context, command);
        },
    };
}

const done: Ran = { errors: '', exit: 0, output: '' };

// value: the word a command holds right after a flag of it.
function after(command: Command, flag: string): string {
    const args = command.args ?? [];
    return args[args.indexOf(flag) + 1] ?? '';
}

// value: a `curl` that writes the bytes it is handed to the file its command names after `--output`, as the real one
// fetches a release; with no bytes it fails as a fetch the server refused, and writes nothing.
export function fetching(bytes: Uint8Array | undefined): Program {
    return {
        answers: (command) => {
            if (bytes === undefined) {
                return {
                    errors: 'curl: (22) The requested URL returned error: 404\n',
                    exit: 22,
                    output: '',
                };
            }
            writeFileSync(after(command, '--output'), bytes, { mode: 0o644 });
            return done;
        },
    };
}

// value: the listing of an archive of one program, as the system's own `tar --numeric-owner -tzv` writes a line.
export const listed = '-rwxr-xr-x  0 501 20 10 Jan  1 00:00 tart.app/Contents/MacOS/tart\n';

// value: a `tar` that says the listing it is handed for `-tzvf`, and lays the program of `tart.app` holding the words
// it is handed in the folder its command names after `-C`, as the real one unpacks the release; with no words it fails
// as an archive that is no gzip, and lays nothing.
export function unpacking(body: string | undefined, listing: string = listed): Program {
    return {
        answers: (command) => {
            if ((command.args ?? []).includes('-tzvf')) {
                return { errors: '', exit: 0, output: listing };
            }
            if (body === undefined) {
                return {
                    errors: 'tar: Error opening archive: Unrecognized archive format\n',
                    exit: 1,
                    output: '',
                };
            }
            const folder = join(after(command, '-C'), 'tart.app', 'Contents', 'MacOS');
            mkdirSync(folder, { mode: 0o755, recursive: true });
            writeFileSync(join(folder, 'tart'), body, { mode: 0o755 });
            return done;
        },
    };
}
