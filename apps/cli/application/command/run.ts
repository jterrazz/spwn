import { here } from '@spwn/core/engine/engine/contract/use';
import type { Choice } from '@spwn/core/engine/engine/contract/use';
import { on as onFlag } from '@spwn/core/kernel/command/usage';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { closed as closedError } from '../gateway/engine.ts';
import type { Answer, Engine } from '../gateway/engine.ts';
import type { Output } from '../gateway/output.ts';
import { terminalName } from '../gateway/uses.ts';
import { attending } from './attending.ts';
import type { Composed } from './composed.ts';
import { halting } from './halting.ts';
import { local, waited } from './local.ts';
import { opened } from './open.ts';
import { asksHelp, flagged, given, requested, withOption } from './options.ts';
import { answeredFor } from './questions.ts';
import type { Again } from './questions.ts';
import { reached } from './reach.ts';
import { nothing, reading } from './reading.ts';
import { answered, attempted, interrupted, left, refuse, say } from './refused.ts';
import { signing, spelling } from './signing.ts';
import { telling } from './telling.ts';
import { heldBack } from './unnamed.ts';
import { unopened } from './unopened.ts';
import { chosenAt, followed, use } from './use.ts';

// value: the machine `--on` names in the words, given as two words or as one.
function machineOn(args: readonly string[]): string {
    const [flags] = flagged(args);
    for (const [at, word] of flags.entries()) {
        if (word === `--${onFlag}` && at + 1 < flags.length) {
            return flags[at + 1] ?? '';
        }
        if (word.startsWith(`--${onFlag}=`)) {
            return word.slice(`--${onFlag}=`.length);
        }
    }
    return '';
}

// value: the one use case of the command line: the words typed are asked of the engine, and each answer is handed to
// the output its reader takes; `--json` picks the data, and the rest is drawn.
export class Run {
    readonly #composed: Composed;

    constructor(composed: Composed) {
        this.#composed = composed;
    }

    // invariant: a command answers through one output, and exits with the status of what refused it: the status of
    // the type of a failure, or the one of the message the command line says by itself. With the engine not there, a
    // command declared `closed` is asked of what answers alone, and any other says that Spwn is not open. A command
    // interrupted exits 130 and prints no more than what became of it: how a call that halts ended, or that an act
    // goes on.
    async do(context: Context, typed: readonly string[], gone?: Context): Promise<number> {
        const { args, data } = requested(typed);
        const out = data ? this.#composed.data : this.#composed.drawn;
        const execute = async (hearing: Context) => await this.execute(hearing, out, args, typed);
        return gone === undefined
            ? await execute(context)
            : await halting(this.#composed, { context, gone, out, typed }, execute);
    }

    private async execute(
        context: Context,
        out: Output,
        args: readonly string[],
        typed: readonly string[],
    ): Promise<number> {
        const ports = this.#composed;
        for (const step of [opened, use, local, reached]) {
            const exit = await step(ports, context, out, args);
            if (exit !== undefined) {
                return step === local && context.signal.aborted ? interrupted : exit;
            }
        }
        const signed = await signing(
            ports,
            { context, out, args },
            {
                data: async (output, words) => await this.asked(context, output, words),
                terminal: async (drawn) =>
                    await new Run({ ...ports, drawn }).asked(context, drawn, args),
                failed: async (error) => await this.ended(context, out, error),
            },
        );
        if (signed !== undefined) {
            return signed;
        }
        const sent = attending(ports, out, this.judged(ports.placed?.(args) ?? args));
        return sent === undefined
            ? say(out, ports.needsTerminal, 'refused')
            : await this.asked(context, out, sent, typed);
    }

    private async asked(context: Context, out: Output, args: readonly string[], typed = args) {
        const ports = this.#composed;
        const { alone, engine } = ports;
        let sent = args;
        let machine = '';
        let read = nothing;
        let late: unknown;
        const answer = (one: Answer): void => {
            read();
            if (context.signal.aborted && one.call !== '' && one.document === undefined) {
                return;
            }
            answered(out, one.call === '' ? one : { ...one, machine });
        };
        let error = await attempted(async () => {
            [sent, machine] = await this.used(context, args);
            if (
                out === ports.drawn &&
                ports.named?.(sent)[0] === 'plugins.import' &&
                !asksHelp(sent)
            ) {
                ports.importing?.();
            }
            read = reading(ports, out, sent, machine);
            await engine?.ask(telling(ports, context, out, sent), sent, answer);
        });
        late = context.signal.aborted ? error : undefined;
        read();
        const through = (asked: Engine | undefined) => async (one: Again) => {
            const refused = await attempted(async () => {
                await asked?.ask(one.context, one.args, answer);
            });
            late = context.signal.aborted ? refused : undefined;
            return refused;
        };
        const first: Again = { args: sent, context: telling(ports, context, out, sent) };
        let last = first;
        [last, error] = await answeredFor(ports, out, [first, error], through(engine));
        error = await waited(ports, context, error, async () => await through(engine)(last));
        if (error === closedError && alone !== undefined && this.closed(sent)) {
            const beside = through(alone);
            [, error] = await answeredFor(ports, out, [first, await beside(first)], beside);
        }
        return context.signal.aborted
            ? left(out, late, { goesOn: ports.goesOn, words: typed })
            : await this.ended(context, spelling(ports, out, sent, machine), error);
    }

    private async ended(context: Context, out: Output, error: unknown): Promise<number> {
        if (context.signal.aborted) {
            return interrupted;
        }
        if (error === undefined) {
            return 0;
        }
        return error === closedError
            ? await unopened(this.#composed, context, out)
            : refuse(out, error);
    }

    // invariant: the doctor judges the PATH of the terminal that asks it, never the one of the process that answers:
    // the command line sends its own, unless the words already give one; a terminal that sets none sends none.
    private judged(args: readonly string[]): readonly string[] {
        const [named, found] = this.#composed.named?.(args) ?? ['', false];
        const { path } = this.#composed;
        if (!found || named !== 'engine.doctor' || path === undefined) {
            return args;
        }
        if (given(args, 'path')) {
            return args;
        }
        return withOption(args, '--path', path);
    }

    // invariant: a command that acts on a machine and gives no `--on` nor `--all-machines` runs where `use` pointed
    // this terminal, and says so first, through the header, so the answer itself stays what `--on` would print; a
    // terminal that chose none, one that came back to This Mac, or one with no name, runs on This Mac and says nothing.
    // The machine chosen is sent as `--on`, so one that is gone is refused as `--on` refuses it, and never answered for
    // This Mac. A choice that cannot be read refuses the command. The machine the command line named, by `--on` or by
    // `use`, is the one its answer names.
    private async used(
        context: Context,
        args: readonly string[],
    ): Promise<readonly [args: readonly string[], machine: string]> {
        const { on } = this.#composed;
        if (on === undefined || asksHelp(args)) {
            return [args, ''];
        }
        const [acts, explicit] = on(args);
        if (!acts) {
            return [args, ''];
        }
        if (explicit) {
            return [args, machineOn(args)];
        }
        const kept = await this.kept(context, args);
        if (kept?.machine === undefined || kept.machine === '' || kept.machine === here) {
            return [args, ''];
        }
        const choice = await followed(this.#composed, context, kept);
        const machine = choice.machine ?? '';
        this.#composed.header?.working(machine, chosenAt(choice));
        return [withOption(args, `--${onFlag}`, machine), machine];
    }

    // value: the choice this terminal keeps, none for words that name every machine, wherever their flag stands on the
    // line, or a terminal with no name; one the system does not name is refused while a choice may be its own.
    private async kept(context: Context, args: readonly string[]): Promise<Choice | undefined> {
        const { terminal, uses } = this.#composed;
        if (uses === undefined || this.everywhere(args)) {
            return undefined;
        }
        if (!(await uses.chosen())) {
            return undefined;
        }
        let named = '';
        try {
            named = (await terminal?.()) ?? '';
        } catch (error) {
            await heldBack(uses, context, error);
            return undefined;
        }
        return terminalName.test(named) ? await uses.read(context, named) : undefined;
    }

    // value: whether the words name every machine, by the flags of the call they reach.
    private everywhere(args: readonly string[]): boolean {
        const [flags] = flagged(args);
        const [call] = this.#composed.named?.(args) ?? [''];
        const settings = call === 'settings.set' || call === 'settings.unset';
        const scopes = settings ? ['--all', '--with-machines'] : [];
        return ['--all-machines', ...scopes].some((flag) => flags.includes(flag));
    }

    // value: whether the words typed, before any flag, open with a command declared `closed`, or reach the call of one
    // by another name: `engine doctor` is `doctor`'s call.
    private closed(args: readonly string[]): boolean {
        const { closed = [], named: naming } = this.#composed;
        const [call, found] = naming?.(args) ?? ['', false];
        if (
            found &&
            closed.some((command) => {
                const [own, is] = naming?.(command.split(' ')) ?? ['', false];
                return is && own === call;
            })
        ) {
            return true;
        }
        const first = args.findIndex((word) => word.startsWith('--'));
        const words = first === -1 ? args : args.slice(0, first);
        for (let named = Math.min(2, words.length); named > 0; named -= 1) {
            if ((this.#composed.closed ?? []).includes(words.slice(0, named).join(' '))) {
                return true;
            }
        }
        return false;
    }

    // invariant: a process refused before any command runs tells why as a refusal, drawn; with nothing to tell, 0.
    tell(error: unknown): number {
        return error === undefined ? 0 : refuse(this.#composed.drawn, error);
    }
}
