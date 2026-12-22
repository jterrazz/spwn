import { here } from '@spwn/core/engine/engine/contract/use';
import type { Choice } from '@spwn/core/engine/engine/contract/use';
import type { Input, Meta } from '@spwn/core/kernel/call/call';
import { on as onFlag } from '@spwn/core/kernel/command/usage';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { closed as closedError } from '../gateway/engine.ts';
import type { Answer, Desktop, Engine } from '../gateway/engine.ts';
import type { Message, Output } from '../gateway/output.ts';
import type { Header, Question, Seat, Shells, Waiting } from '../gateway/terminal.ts';
import { terminalName } from '../gateway/uses.ts';
import type { Uses } from '../gateway/uses.ts';
import { asked, asksHelp, local, waited } from './local.ts';
import { reached } from './reach.ts';
import { refuse, say } from './refused.ts';
import { attending, openingOf, signed, vouched } from './signing.ts';
import type { Opening } from './signing.ts';
import { chosenAt, followed, opened, use } from './use.ts';

// value: what the command line is composed of. `name` is the name the program answers to; `notOpen`, `opening` and
// `notOpened` what it says when the engine is not there, when it asked the desktop app to start, and when the app could
// not be; `alone` what answers a command declared `closed` when the engine is not there, and `closed` those commands,
// by their words; `named` the call the words reach by every call the program declares, and `path` the folders this
// terminal searches for a program, which the doctor is sent to judge; `terminal` the name of the terminal it runs in,
// empty outside one, read when a command needs it alone, `uses` where its choice is kept, `on` whether the words name a call that acts on a machine and
// whether they give `--on`, `header` what is said first of a command `use` redirected, and `now` the clock a choice is
// dated by; `shells` the scripts of `completion`, `seat` the person at this terminal, `editor` and `preferences` the
// editor his environment names and his preferences file, empty with no home, `prepare` the making of its folder,
// `needsTerminal` what is said when a command needs a person and none is here, `questions` the refusals a question
// answers and `inputs` the inputs each call declares; `waiting` the refusal a person waits past, and its line; `tell`
// says a sentence beside the answers; `ssh` the system's own ssh, none to run none, and `reaches` the
// declarations of the calls answered by running it.
export type Composed = {
    readonly alone?: Engine;
    readonly closed?: readonly string[];
    readonly data: Output;
    readonly desktop?: Desktop;
    readonly drawn: Output;
    readonly editor?: string;
    readonly engine?: Engine;
    readonly header?: Header;
    readonly importing?: () => void;
    readonly inputs?: (call: string) => readonly Input[];
    readonly name?: string;
    readonly named?: (words: readonly string[]) => readonly [call: string, found: boolean];
    readonly needsTerminal?: Message | undefined;
    readonly notOpen?: Message | undefined;
    readonly notOpened?: Message | undefined;
    readonly now?: () => Date;
    readonly on?: (words: readonly string[]) => readonly [acts: boolean, given: boolean];
    readonly opening?: Message | undefined;
    readonly path?: string;
    readonly placed?: (words: readonly string[]) => readonly string[];
    readonly preferences?: string;
    readonly prepare?: (context: Context) => Promise<void>;
    readonly questions?: readonly Question[];
    readonly reaches?: readonly Meta[];
    readonly seat?: Seat;
    readonly shells?: Shells;
    readonly ssh?: string;
    readonly tell?: (sentence: string) => void;
    readonly terminal?: () => Promise<string>;
    readonly uses?: Uses;
    readonly waiting?: Waiting;
};

// value: the option every command takes that picks the output, and no call reads.
const asData = '--json';

// value: the status of a command interrupted, as `messages.yaml` lists it: nothing more is printed.
const interrupted = 130;

// value: the words of a command before a lone `--`, where its flags are, and the rest from that `--` on, words the
// command line never reads as a flag.
export function flagged(
    args: readonly string[],
): readonly [flags: readonly string[], words: readonly string[]] {
    const at = args.indexOf('--');
    return at === -1 ? [args, []] : [args.slice(0, at), args.slice(at)];
}

// value: what refused a step, none when it ended well.
async function attempted(step: () => Promise<void>): Promise<unknown> {
    let refused: unknown;
    try {
        await step();
    } catch (error) {
        refused = error;
    }
    return refused;
}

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
    readonly composed: Composed;

    constructor(composed: Composed) {
        this.composed = composed;
    }

    // invariant: a command answers through one output, and exits with the status of what refused it: the status of
    // the type of a failure, or the one of the message the command line says by itself. With the engine not there, a
    // command declared `closed` is asked of what answers alone, and any other says that Spwn is not open. A command
    // interrupted prints nothing more and exits 130.
    async do(context: Context, typed: readonly string[]): Promise<number> {
        let out = this.composed.drawn;
        let args = typed;
        const [flags, words] = flagged(typed);
        if (flags.includes(asData)) {
            out = this.composed.data;
            args = [...flags.filter((word) => word !== asData), ...words];
        }
        for (const answered of [opened, use, local, reached]) {
            const exit = await answered(this, context, out, args);
            if (exit !== undefined) {
                return exit;
            }
        }
        return await this.asked(context, out, this.judged(this.composed.placed?.(args) ?? args));
    }

    private async asked(context: Context, out: Output, args: readonly string[]): Promise<number> {
        const { alone, engine } = this.composed;
        if (vouched(this, out, args)) {
            return say(out, this.composed.needsTerminal, 'refused');
        }
        let sent = args;
        let machine = '';
        const openings: Opening[] = [];
        let attended = false;
        const answer = (one: Answer): void => {
            const opening = attended ? openingOf(one) : undefined;
            if (opening !== undefined) {
                openings.push(opening);
                return;
            }
            out.answer(one.call === '' ? one : { ...one, machine });
        };
        let error = await attempted(async () => {
            [sent, machine] = await this.used(context, args);
            if (
                out === this.composed.drawn &&
                this.composed.named?.(sent)[0] === 'plugins.import' &&
                !asksHelp(sent)
            ) {
                this.composed.importing?.();
            }
            const seated = attending(this, out, sent);
            attended = seated !== undefined;
            sent = seated ?? sent;
            await engine?.ask(context, sent, answer);
        });
        const again = error === undefined ? undefined : await asked(this, error, sent);
        if (again !== undefined && engine !== undefined) {
            error = await attempted(async () => {
                await engine.ask(context, again, answer);
            });
        }
        const last = again ?? sent;
        if (engine !== undefined) {
            error = await waited(
                this,
                context,
                error,
                async () =>
                    await attempted(async () => {
                        await engine.ask(context, last, answer);
                    }),
            );
        }
        if (error === closedError && alone !== undefined && this.closed(sent)) {
            error = await attempted(async () => {
                await alone.ask(context, sent, answer);
            });
        }
        let exit = 0;
        const [opening] = error === undefined ? openings : [];
        if (opening !== undefined) {
            error = await attempted(async () => {
                exit = await signed(this, context, opening);
            });
        }
        return error === undefined && !context.signal.aborted
            ? exit
            : this.ended(context, out, error);
    }

    private ended(context: Context, out: Output, error: unknown): number {
        if (context.signal.aborted) {
            return interrupted;
        }
        if (error === undefined) {
            return 0;
        }
        return error === closedError ? say(out, this.composed.notOpen) : refuse(out, error);
    }

    // invariant: the doctor judges the PATH of the terminal that asks it, never the one of the process that answers:
    // the command line sends its own, unless the words already give one; a terminal that sets none sends none.
    private judged(args: readonly string[]): readonly string[] {
        const [named, found] = this.composed.named?.(args) ?? ['', false];
        const { path } = this.composed;
        if (!found || named !== 'engine.doctor' || path === undefined) {
            return args;
        }
        if (args.some((word) => word === '--path' || word.startsWith('--path='))) {
            return args;
        }
        return [...args, '--path', path];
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
        const { on } = this.composed;
        if (on === undefined || asksHelp(args)) {
            return [args, ''];
        }
        const [acts, given] = on(args);
        if (!acts) {
            return [args, ''];
        }
        if (given) {
            return [args, machineOn(args)];
        }
        const kept = await this.kept(context, args);
        if (kept?.machine === undefined || kept.machine === '' || kept.machine === here) {
            return [args, ''];
        }
        const choice = await followed(this, context, kept);
        const machine = choice.machine ?? '';
        this.composed.header?.working(machine, chosenAt(choice));
        const [flags, words] = flagged(args);
        return [[...flags, `--${onFlag}`, machine, ...words], machine];
    }

    // value: the choice this terminal keeps, none for words that name every machine, wherever their flag stands on the
    // line, or a terminal with no name.
    private async kept(context: Context, args: readonly string[]): Promise<Choice | undefined> {
        const { terminal, uses } = this.composed;
        if (uses === undefined || this.everywhere(args)) {
            return undefined;
        }
        if (!(await uses.chosen())) {
            return undefined;
        }
        const named = (await terminal?.()) ?? '';
        return terminalName.test(named) ? await uses.read(context, named) : undefined;
    }

    // value: whether the words name every machine, by the flags of the call they reach.
    private everywhere(args: readonly string[]): boolean {
        const [flags] = flagged(args);
        const [call] = this.composed.named?.(args) ?? [''];
        const settings = call === 'settings.set' || call === 'settings.unset';
        const scopes = settings ? ['--all', '--with-machines'] : [];
        return ['--all-machines', ...scopes].some((flag) => flags.includes(flag));
    }

    // value: whether the words typed, before any flag, open with a command declared `closed`, or reach the call of one
    // by another name: `engine doctor` is `doctor`'s call (E2E-FIX-A #6).
    private closed(args: readonly string[]): boolean {
        const { closed = [], named: naming } = this.composed;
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
            if ((this.composed.closed ?? []).includes(words.slice(0, named).join(' '))) {
                return true;
            }
        }
        return false;
    }

    // invariant: a process refused before any command runs tells why as a refusal, drawn; with nothing to tell, 0.
    tell(error: unknown): number {
        return error === undefined ? 0 : refuse(this.composed.drawn, error);
    }
}
