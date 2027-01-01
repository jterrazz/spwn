import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Program as Kept } from '../../contract/documents.ts';
import {
    hostFailed,
    notMade,
    rollbackFailed,
    rolledBack,
    unpinned,
    unreached,
    unverified,
} from '../../contract/modes.ts';
import type { Machine } from '../domain/machine.ts';
import { runs } from '../domain/made.ts';
import {
    answers,
    back,
    before,
    discard,
    hello,
    programPath,
    replace,
    runnable,
    sum,
    summed,
    swap,
    write,
} from '../domain/program.ts';
import { ExitedError, hadNoRoom } from './exited.ts';
import type { Guests, Said, Shell } from './gateway/guest.ts';
import type { Machines } from './machines.ts';

// value: the guest's own program of this build: the version it answers, the sum its build recorded, and its bytes,
// lent anew at each call to the one use they are read for and held to that sum, or refused.
export type Program = {
    readonly lend: <T>(use: (bytes: Uint8Array) => Promise<T>) => Promise<T>;
    readonly sum: string;
    readonly version: string;
};

// value: how long the program in its place is given to answer its hello, and how long each other step is given, in
// milliseconds.
const helloTime = 20_000;
const stepTime = 60_000;

const decoder = new TextDecoder();

function within(context: Context, milliseconds: number): Context {
    return {
        signal: AbortSignal.any([context.signal, AbortSignal.timeout(milliseconds)]),
        values: context.values,
    };
}

// value: the same context, which the caller giving up does not end.
function kept(context: Context): Context {
    return { signal: new AbortController().signal, values: context.values };
}

// value: a step run in the machine within its time: one that exited other than zero is an error, with what it said.
async function run(
    context: Context,
    shell: Shell,
    words: readonly string[],
    input?: Uint8Array,
): Promise<Said> {
    const said = await shell.run(within(context, stepTime), words, input);
    if (said.exit !== 0) {
        throw new ExitedError(words[0] ?? '', said);
    }
    return said;
}

// value: the staged copy taken away, whatever the caller does meanwhile; a failure of it is left unsaid.
async function discarded(context: Context, shell: Shell): Promise<void> {
    await run(kept(context), shell, discard()).catch(() => undefined);
}

// value: the program of this build kept in the machines this Mac's engine made, reached through the host key pinned
// for each; made reads the engine's own record that it made a machine.
export class Keeper {
    readonly guests: Guests;
    // value: how long the hello is waited for, in milliseconds.
    readonly hello: number;
    readonly machines: Machines;
    readonly made: (context: Context, name: string) => Promise<boolean>;
    readonly program: Program;

    constructor(given: {
        readonly guests: Guests;
        readonly hello?: number;
        readonly machines: Machines;
        readonly made: (context: Context, name: string) => Promise<boolean>;
        readonly program: Program;
    }) {
        this.guests = given.guests;
        this.hello = given.hello ?? helloTime;
        this.machines = given.machines;
        this.made = given.made;
        this.program = given.program;
    }

    // invariant: the program is written only into a running machine this Mac's engine made, by its record on this
    // Mac, and only over a dial its pinned host key answered; a matching version skips a write only when the installed bytes
    // also match this build's sum. Only a write borrows the embedded program, once, for the duration of the
    // write: bytes that cannot be read or do not hold to the sum the build recorded are never written. The program is
    // written beside its place, summed there and held to the sum the build recorded before it replaces anything: a copy
    // that differs is taken away. It then takes the program's place in one rename, the program before
    // kept beside it as the copy before only when that program answered a version, and must answer this build's
    // version in its place, or the copy before is put back, even when the caller gave up. The copy before is kept once
    // the new program answered, as the one way back.
    async keep(context: Context, name: string): Promise<Kept> {
        const machine = await this.machines.machine(context, name);
        let made: boolean;
        try {
            made = await this.made(context, machine.id);
        } catch (error) {
            throw hostFailed.because(machine.name, error);
        }
        if (!made) {
            throw notMade.of(machine.name);
        }
        runs(machine);
        let fingerprint: string;
        try {
            fingerprint = await this.guests.pinned(context, machine.id);
        } catch (error) {
            throw hostFailed.because(machine.name, error);
        }
        if (fingerprint === '') {
            throw unpinned.of(machine.name);
        }
        let shell: Shell;
        try {
            shell = await this.guests.dial(context, machine.id, fingerprint);
        } catch (error) {
            throw unreached.because(machine.name, error);
        }
        try {
            const brought = await this.#brought(context, shell, machine);
            return { machine: machine.name, version: this.program.version, ...brought };
        } finally {
            await shell.close();
        }
    }

    // invariant: a disk with no room for the copy fails no keep: the copy is taken away, the program before stays as it
    // was, and the keep says so, since only the owner frees room, with the machine on. Any other cause fails it.
    async #brought(
        context: Context,
        shell: Shell,
        machine: Machine,
    ): Promise<Pick<Kept, 'full' | 'written'>> {
        const { error: silence, said } = await this.#hello(context, shell);
        const answered = silence === undefined;
        if (answered && said === '' && (await this.#current(context, shell, machine))) {
            return { written: false };
        }
        if (!answered && (await this.#current(context, shell, machine).catch(() => false))) {
            await this.#again(context, shell, machine);
            return { written: false };
        }
        try {
            await this.#write(context, shell, machine, answered);
            return { written: true };
        } catch (error) {
            if (!hadNoRoom(error)) {
                throw error;
            }
            return { full: answered ? 'answers' : 'silent', written: false };
        }
    }

    // invariant: a program that holds the bytes of this build and does not answer is not written again, a hundred
    // megabytes that would change nothing: it is let run and asked once more, and one still silent fails the keep.
    async #again(context: Context, shell: Shell, { name }: Machine): Promise<void> {
        await run(context, shell, runnable()).catch(() => undefined);
        const { error, said } = await this.#hello(context, shell);
        if (error !== undefined || said !== '') {
            const why = error?.message ?? said;
            throw unreached.because(
                name,
                new Error(`its program has the bytes of this Spwn and does not answer: ${why}`),
            );
        }
    }

    // value: whether the program in its place holds the bytes this build ships; one that cannot be summed is unverified.
    async #current(context: Context, shell: Shell, machine: Machine): Promise<boolean> {
        let installed: Said;
        try {
            installed = await run(context, shell, sum(machine.system ?? '', programPath));
        } catch (error) {
            throw unverified.because(machine.name, error);
        }
        const digest = summed(decoder.decode(installed.output));
        if (!digest) {
            throw unverified.of(machine.name);
        }
        return digest === this.program.sum;
    }

    async #write(
        context: Context,
        shell: Shell,
        machine: Machine,
        answered: boolean,
    ): Promise<void> {
        const { name } = machine;
        await this.#written(context, shell, name);
        let printed: Said;
        try {
            printed = await run(context, shell, sum(machine.system ?? ''));
        } catch (error) {
            await discarded(context, shell);
            throw unverified.because(name, error);
        }
        if (summed(decoder.decode(printed.output)) !== this.program.sum) {
            await discarded(context, shell);
            throw unverified.of(name);
        }
        try {
            await run(context, shell, answered ? swap() : replace());
        } catch (error) {
            await discarded(context, shell);
            throw unreached.because(name, error);
        }
        const now = await this.#hello(context, shell);
        if (now.said === '' && now.error === undefined) {
            return;
        }
        try {
            await run(kept(context), shell, back());
        } catch (error) {
            throw rollbackFailed.because(`${name}: ${before}`, error);
        }
        throw rolledBack.of(`${name}: ${now.error?.message ?? now.said}`);
    }

    // value: the program lent and written to the staged copy, its bytes let go once the write ended: a program that
    // cannot be read is unverified and stages nothing, a write that fails takes its copy away once the program is let
    // go.
    async #written(context: Context, shell: Shell, name: string): Promise<void> {
        const loan = { lent: false };
        try {
            await this.program.lend(async (bytes) => {
                loan.lent = true;
                await run(context, shell, write(), bytes);
            });
        } catch (error) {
            if (!loan.lent) {
                throw unverified.because(name, error);
            }
            await discarded(context, shell);
            throw unreached.because(name, error);
        }
    }

    // value: what the program in its place says of its version: nothing when it answers this build's, else what it
    // said; an error when it answered no version at all, by its status, its words never reached, or its silence.
    async #hello(
        context: Context,
        shell: Shell,
    ): Promise<{ readonly error?: Error; readonly said: string }> {
        try {
            const said = await shell.run(within(context, this.hello), hello());
            if (said.exit !== 0) {
                return { error: new ExitedError(programPath, said), said: '' };
            }
            const output = decoder.decode(said.output);
            return answers(output, this.program.version)
                ? { said: '' }
                : { said: `the program in its place says it is ${output.trim()}` };
        } catch (error) {
            return {
                error: held(error) ?? (error instanceof Error ? error : new Error(String(error))),
                said: '',
            };
        }
    }
}
