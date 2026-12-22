import type { Context } from '../../../../kernel/confirmation/context.ts';
import { unsigned } from '../../contract/errors.ts';
import type { Ran, Runner } from '../../contract/local.ts';
import type { Signatures } from '../../contract/signatures.ts';
import { trimmed } from '../domain/spaces.ts';
import { cleaned } from './resolved.ts';

// value: the one `codesign` of macOS, by its absolute path, never one found on a PATH.
const codesign = '/usr/bin/codesign';

// value: a team as Apple names it: ten letters or digits.
const team = /^[A-Z0-9]{10}$/u;

// value: the most codesign is let say of one read, 64 KiB.
const most = 65_536;

// value: codesign run through the door.
export class Codesign implements Signatures {
    readonly #runner: Runner;

    constructor(runner: Runner) {
        this.#runner = runner;
    }

    // invariant: the code is verified with `--verify --strict` before anything of it is read, and its team is the one
    // line `TeamIdentifier=` its display writes, which must be a team of ten letters or digits; `not set`, no line or
    // two lines are no team. A path that is not from the root and clean is refused before anything runs, so no path is
    // ever read as an option.
    async team(context: Context, path: string): Promise<string> {
        if (!path.startsWith('/') || cleaned(path) !== path) {
            throw unsigned.of(`${path}: not an absolute and clean path`);
        }
        const verified = await this.#read(context, ['--verify', '--strict', path]);
        if (verified.exit !== 0) {
            throw unsigned.of(`${path}: ${trimmed(`${verified.errors} ${verified.output}`)}`);
        }
        const shown = await this.#read(context, ['--display', '--verbose=2', path]);
        if (shown.exit !== 0) {
            throw unsigned.of(`${path}: ${trimmed(`${shown.errors} ${shown.output}`)}`);
        }
        const named = `${shown.errors}\n${shown.output}`
            .split('\n')
            .map((line) => trimmed(line))
            .filter((line) => line.startsWith('TeamIdentifier='))
            .map((line) => line.slice('TeamIdentifier='.length));
        const [only] = named;
        if (named.length !== 1 || only === undefined || !team.test(only)) {
            throw unsigned.of(`${path}: it names no team`);
        }
        return only;
    }

    async #read(context: Context, args: readonly string[]): Promise<Ran> {
        return await this.#runner.run(context, { args, env: [], most, program: codesign });
    }
}
