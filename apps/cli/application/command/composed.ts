import type { login } from '@spwn/core';
import type { Input, Meta } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type { Desktop, Engine, Last } from '../gateway/engine.ts';
import type { Message, Output } from '../gateway/output.ts';
import type { Header, Opening, Question, Seat, Shells, Waiting } from '../gateway/terminal.ts';
import type { Uses } from '../gateway/uses.ts';

type Timed = { readonly header?: Header; readonly uses?: Uses };

// invariant: a command that keeps a choice or announces a step has one clock for both.
// value: each reader can ask for its part alone without losing that guarantee.
export type Dated<K extends keyof Timed> =
    | (Pick<Timed, K> & { readonly now: () => Date })
    | Readonly<Partial<Record<'now' | K, never>>>;

// value: the program names each call and its inputs. `on` says whether a machine is needed and whether one was given.
type Declarations = {
    readonly closed?: readonly string[];
    readonly inputs?: (call: string) => readonly Input[];
    readonly name?: string;
    readonly named?: (words: readonly string[]) => readonly [call: string, found: boolean];
    readonly on?: (words: readonly string[]) => readonly [acts: boolean, given: boolean];
    readonly placed?: (words: readonly string[]) => readonly string[];
    readonly questions?: readonly Question[];
    readonly reaches?: readonly Meta[];
    readonly told?: readonly string[];
};

// value: the engine answers calls. With the app closed, `alone` answers the calls declared in `closed`.
type Access = {
    readonly alone?: Engine;
    readonly desktop?: Desktop;
    readonly engine?: Engine;
    readonly notOpen?: Message | undefined;
    readonly notOpened?: Message | undefined;
    readonly opening?: Message | undefined;
    readonly refusedLast?: (context: Context) => Promise<Last | undefined>;
};

// value: the editor, its preferences file and what the terminal can read back after a change.
type Preferences = {
    readonly editor?: (context: Context) => Promise<Opening>;
    readonly preferences?: string;
    readonly prepare?: (context: Context) => Promise<void>;
    readonly saved?: () => Promise<string | undefined>;
    readonly strayed?: (key: string) => Promise<boolean>;
};

// value: a program reads `data`. A person reads `drawn` and can answer at `seat`. The terminal name identifies its machine choice.
type Terminal = {
    readonly awaiting?: (words: readonly string[]) => Promise<string>;
    readonly data: Output;
    readonly drawn: Output;
    readonly importing?: () => void;
    readonly needsTerminal?: Message | undefined;
    readonly noRecovery?: Message | undefined;
    readonly path?: string;
    readonly seat?: Seat;
    readonly shells?: Shells;
    readonly login?: typeof login;
    readonly terminal?: () => Promise<string>;
    readonly waiting?: Waiting;
};

// value: the words for an act that continues, one whose end is pending and one that ended before cancellation.
type Interruption = {
    readonly ending?: (call: Meta) => Message | undefined;
    readonly goesOn?: (call: Meta) => Message | undefined;
    readonly tooLate?: Message | undefined;
};

// value: the runner receives the whole composition. Each command names its own subset.
export type Composed = Access &
    Dated<'header' | 'uses'> &
    Declarations &
    Interruption &
    Preferences &
    Terminal;
