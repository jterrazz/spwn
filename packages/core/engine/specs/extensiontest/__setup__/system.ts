import type { Ran } from '../../../../extension/machine.ts';
import type { Hearing } from '../../../../kernel/call/hearing.ts';
import type { Laid } from './home.ts';

// value: what a run of a system's machine answers: its exit status and what it printed on its two streams.
export interface Answered {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

// value: a home a machine boots with: the folder its user has as home and runs in, and the files laid there, each by
// its path below it, with the mode and the owner the disk gave it.
export interface Ground {
    readonly files: Readonly<Record<string, Laid>>;
    readonly home: string;
    readonly workdir: string;
}

// value: a system a machine of the harness runs on: its name, and a fresh machine of it booted with a ground, or with
// the system's own home when none is given; a booted machine answers each run by the models of its programs.
export interface System {
    readonly boot: (ground?: Ground) => { readonly run: (argv: readonly string[]) => Answered };
    readonly name: string;
}

// value: a program of a proof that lasts: it says what it says as it goes, lets the milliseconds it says pass, and ends
// by itself or by its signal.
export type Lasting = (
    say: (said: string) => void,
    signal: AbortSignal,
    pass: (milliseconds: number) => void,
) => Promise<Ran>;

// invariant: no clock runs a lasting program: its time is the one it says passes, held to the bound its hearer gives as
// the runner of the engine holds it.
export async function lastingOn(
    program: Lasting,
    signal: AbortSignal,
    hearing: Hearing | undefined,
): Promise<Ran> {
    let left = hearing?.within ?? Number.POSITIVE_INFINITY;
    return await program(
        (said) => {
            left = hearing?.hear(said) ?? left;
        },
        signal,
        (milliseconds) => {
            left -= milliseconds;
            if (left <= 0) {
                hearing?.spent();
            }
        },
    );
}
