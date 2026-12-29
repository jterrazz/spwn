import { here } from '@spwn/core/engine/engine/contract/use';
import type { Choice } from '@spwn/core/engine/engine/contract/use';
import type { Input, Meta } from '@spwn/core/kernel/call/call';
import { on as onFlag } from '@spwn/core/kernel/command/usage';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { closed as closedError } from '../gateway/engine.ts';
import type { Answer, Desktop, Engine, Last } from '../gateway/engine.ts';
import type { Message, Output } from '../gateway/output.ts';
import type { Header, Opening, Question, Seat, Shells, Waiting } from '../gateway/terminal.ts';
import { terminalName } from '../gateway/uses.ts';
import type { Uses } from '../gateway/uses.ts';
import { attending } from './attending.ts';
import { asksHelp, flagged, local, waited } from './local.ts';
import { answeredFor } from './questions.ts';
import type { Again } from './questions.ts';
import { reached } from './reach.ts';
import { nothing, reading } from './reading.ts';
import { answered, attempted, interrupted, left, refuse, say } from './refused.ts';
import { signing, spelling } from './signing.ts';
import { telling } from './telling.ts';
import { heldBack } from './unnamed.ts';
import { unopened } from './unopened.ts';
import { chosenAt, followed, opened, use } from './use.ts';

// invariant: a command line that dates a choice or tells the hour of a step has one clock for both.
type Dated =
    | { readonly header?: Header; readonly now: () => Date; readonly uses?: Uses }
    | { readonly header?: never; readonly now?: never; readonly uses?: never };

// value: what the command line is composed of. `name` is the name the program answers to; `notOpen`, `opening` and
// `notOpened` what it says when the engine is not there, and when the desktop app was asked to start or could not be;
// `awaiting` the text a command waits for after `--confirm`; `alone` what answers a command declared `closed` when the engine is not there, and `closed` those commands, by their
// words; `named` the call the words reach by every call the program declares, and `path` the folders this terminal
// searches for a program; `terminal` the name of the terminal it runs in, empty outside one, `uses` where its choice is
// kept, `on` whether the words name a call that acts on a machine and whether they give `--on`, `header` what a command
// `use` redirected says first, and `now` the clock a choice is dated by; `shells` the scripts of `completion`, `seat`
// the person at this terminal, `editor` and `preferences` the editor and the owner's preferences file, empty with no
// home, `prepare` the making of its folder, `needsTerminal` and `noRecovery` what a command that needs a person, with
// none here, or that wakes or unlocks another Mac is told, `questions` the refusals a question answers and `inputs` the
// inputs each call declares; `waiting` the refusal a person waits past, and its line; `goesOn` what is said of an act that goes on once its person left, `ending` of one that is still being ended, and `tooLate` of one that ended before its cancel; `ssh` the system's own ssh, and
// `reaches` the declarations of the calls answered by running it; `saved` the text of the preferences file, and
// `refusedLast` why the last start of the engine was refused; `strayed` whether the folder the command is typed in names a program under a key; `told` the calls whose steps are said
// as they begin.
export type Composed = Dated & {
    readonly alone?: Engine;
    readonly awaiting?: (words: readonly string[]) => Promise<string>;
    readonly closed?: readonly string[];
    readonly data: Output;
    readonly desktop?: Desktop;
    readonly drawn: Output;
    readonly editor?: (context: Context) => Promise<Opening>;
    readonly ending?: (call: Meta) => Message | undefined;
    readonly engine?: Engine;
    readonly goesOn?: (call: Meta) => Message | undefined;
    readonly importing?: () => void;
    readonly inputs?: (call: string) => readonly Input[];
    readonly name?: string;
    readonly named?: (words: readonly string[]) => readonly [call: string, found: boolean];
    readonly needsTerminal?: Message | undefined;
    readonly noRecovery?: Message | undefined;
    readonly notOpen?: Message | undefined;
    readonly notOpened?: Message | undefined;
    readonly on?: (words: readonly string[]) => readonly [acts: boolean, given: boolean];
    readonly opening?: Message | undefined;
    readonly path?: string;
    readonly placed?: (words: readonly string[]) => readonly string[];
    readonly preferences?: string;
    readonly prepare?: (context: Context) => Promise<void>;
    readonly questions?: readonly Question[];
    readonly reaches?: readonly Meta[];
    readonly refusedLast?: (context: Context) => Promise<Last | undefined>;
    readonly saved?: () => Promise<string | undefined>;
    readonly seat?: Seat;
    readonly shells?: Shells;
    readonly ssh?: string;
    readonly strayed?: (key: string) => Promise<boolean>;
    readonly terminal?: () => Promise<string>;
    readonly told?: readonly string[];
    readonly tooLate?: Message | undefined;
    readonly waiting?: Waiting;
};

// value: the option every command takes that picks the output, and no call reads.
export const asData = '--json';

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
    // interrupted exits 130 and prints no more than what became of it: how a call that halts ended, or that an act
    // goes on.
    async do(context: Context, typed: readonly string[]): Promise<number> {
        let out = this.composed.drawn;
        let args = typed;
        const [flags, words] = flagged(typed);
        if (flags.includes(asData)) {
            out = this.composed.data;
            args = [...flags.filter((word) => word !== asData), ...words];
        }
        for (const step of [opened, use, local, reached, signing]) {
            const exit = await step(this, context, out, args);
            if (exit !== undefined) {
                return step === local && context.signal.aborted ? interrupted : exit;
            }
        }
        const sent = attending(this, out, this.judged(this.composed.placed?.(args) ?? args));
        return sent === undefined
            ? say(out, this.composed.needsTerminal, 'refused')
            : await this.asked(context, out, sent, typed);
    }

    drawing(drawn: Output): Run {
        return new Run({ ...this.composed, drawn });
    }

    async asked(context: Context, out: Output, args: readonly string[], typed = args) {
        const { alone, engine } = this.composed;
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
                out === this.composed.drawn &&
                this.composed.named?.(sent)[0] === 'plugins.import' &&
                !asksHelp(sent)
            ) {
                this.composed.importing?.();
            }
            read = reading(this, out, sent, machine);
            await engine?.ask(telling(this, context, out, sent), sent, answer);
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
        const first: Again = { args: sent, context: telling(this, context, out, sent) };
        let last = first;
        [last, error] = await answeredFor(this, out, [first, error], through(engine));
        error = await waited(this, context, error, async () => await through(engine)(last));
        if (error === closedError && alone !== undefined && this.closed(sent)) {
            const beside = through(alone);
            [, error] = await answeredFor(this, out, [first, await beside(first)], beside);
        }
        return context.signal.aborted
            ? left(out, late, { goesOn: this.composed.goesOn, words: typed })
            : await this.ended(context, spelling(this, out, sent, machine), error);
    }

    async ended(context: Context, out: Output, error: unknown): Promise<number> {
        if (context.signal.aborted) {
            return interrupted;
        }
        if (error === undefined) {
            return 0;
        }
        return error === closedError ? await unopened(this, context, out) : refuse(out, error);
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
    // line, or a terminal with no name; one the system does not name is refused while a choice may be its own.
    private async kept(context: Context, args: readonly string[]): Promise<Choice | undefined> {
        const { terminal, uses } = this.composed;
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
        const [call] = this.composed.named?.(args) ?? [''];
        const settings = call === 'settings.set' || call === 'settings.unset';
        const scopes = settings ? ['--all', '--with-machines'] : [];
        return ['--all-machines', ...scopes].some((flag) => flags.includes(flag));
    }

    // value: whether the words typed, before any flag, open with a command declared `closed`, or reach the call of one
    // by another name: `engine doctor` is `doctor`'s call.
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
