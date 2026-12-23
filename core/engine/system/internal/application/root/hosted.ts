import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { failed, rootKept, rootRefused, rootUnsupervised } from '../../../contract/errors.ts';
import type { Command, Ran } from '../../../contract/local.ts';
import type { Admin, Authorized, Child } from '../../../contract/root.ts';
import type { Held } from './held.ts';
import { authorized, program } from './steps.ts';
import { answer, asked, inputOf, Lines } from './wire.ts';
import type { Answer, Request } from './wire.ts';

function said(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: what an act threw, nothing when it threw none.
async function caught(act: () => Promise<void>): Promise<unknown[]> {
    try {
        await act();
        return [];
    } catch (error) {
        return [error];
    }
}

// value: a step as its failure names it: its program, or every word when `env` runs the program.
function named(step: Command): string {
    return ['/usr/bin/env', 'env'].includes(step.program)
        ? [step.program, ...(step.args ?? [])].join(' ')
        : step.program;
}

// value: the authorization of one plan on a host, held by the plan's child and by the host's one hold on root.
export class HostRoot implements Authorized {
    readonly #child: Child;
    readonly #held: Held;
    readonly #reads: Lines;
    readonly #steps: readonly Admin[];
    #asking: Promise<undefined> = Promise.resolve(undefined);
    #ended = false;

    constructor(child: Child, held: Held, steps: readonly Admin[]) {
        this.#child = child;
        this.#held = held;
        this.#reads = new Lines(child.out);
        this.#steps = steps;
    }

    // invariant: one ask at a time: an ask made while another waits for its answer is written once that answer was
    // read, so each reads the answer to its own line.
    async ask(line: Request): Promise<Answer> {
        const before = this.#asking;
        const { promise, resolve } = Promise.withResolvers<undefined>();
        this.#asking = promise;
        try {
            await before;
            return await this.#asked(line);
        } finally {
            resolve(undefined);
        }
    }

    // invariant: one line written, one line read: an answer that says an error is that error.
    async #asked(line: Request): Promise<Answer> {
        await asked(this.#child.in, line);
        const read = await this.#reads.next();
        if (read === undefined) {
            throw new Error('the child of the plan ended without an answer');
        }
        const told = answer(read);
        if (told.error !== undefined && told.error !== '') {
            throw new Error(told.error);
        }
        return told;
    }

    // invariant: a command runs in the plan's child, behind `sudo -n --` and the guard, which runs it by the
    // authorization given or fails, and never asks; one that is not an admin step of the plan is refused on both sides
    // of the pipe, and one whose guard was killed before its end is a failure, never a step that ran.
    async run(_context: Context, command: Command): Promise<Ran> {
        if (this.#ended || !authorized(this.#steps, command)) {
            throw rootRefused.of(command.program);
        }
        let told: Answer;
        try {
            told = await this.ask({
                ...inputOf(command),
                run: [command.program, ...(command.args ?? [])],
            });
        } catch (error) {
            throw failed.because(command.program, error);
        }
        if (told.refused === true) {
            throw rootRefused.of(command.program);
        }
        if (told.unsupervised === true) {
            throw rootUnsupervised.of(named(command));
        }
        return { errors: told.errors ?? '', exit: told.exit ?? 0, output: told.output ?? '' };
    }

    // invariant: it gives the authorization back even when the plan was interrupted: the child is told the plan ended,
    // gives the rights back, and exits; an exit that says it could not is said, each failure on a line of its own as Go
    // joins them, and the plan's hold on root ends either way.
    async end(): Promise<void> {
        if (this.#ended) {
            return;
        }
        this.#ended = true;
        try {
            const failures = [
                ...(await caught(async () => {
                    await this.#child.in.close();
                })),
                ...(await caught(async () => {
                    await this.#child.wait();
                })),
            ];
            if (failures.length > 0) {
                throw rootKept.because(
                    program,
                    new Error(failures.map((one) => said(one)).join('\n')),
                );
            }
        } finally {
            this.#held.release();
        }
    }
}
