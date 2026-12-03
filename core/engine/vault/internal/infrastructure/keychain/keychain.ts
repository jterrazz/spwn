import { keychain as programService } from '../../../../../kernel/configuration/place.ts';
import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { kept } from '../../../../../kernel/secret/screen.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Value } from '../../../../../kernel/secret/value.ts';
import type { Command, Ran, Runner } from '../../../../system/contract/local.ts';
import { keychainLocked } from '../../../contract/modes.ts';
import type { Keychain } from '../../application/gateway/gateway.ts';
import { screened, unchained } from './screened.ts';

// value: the one `security` of macOS, by its absolute path, never one found on a PATH.
const security = '/usr/bin/security';

// value: the clock a run of `security` is bounded by, in milliseconds of the wall: its time now, and a timer that
// resolves once a time is reached, or at once when the signal it is handed is aborted.
export type Timer = {
    readonly now: () => number;
    readonly timer: (at: number, cancelled?: AbortSignal) => Promise<void>;
};

// value: the longest one run of `security` may take: an act on a keychain that answers takes a fraction of it, so a
// run still going at the bound is one waiting on a person, behind a prompt to unlock or to allow, and is ended.
export const bound = 10_000;

// value: the service every item of the program is kept under, and no other.
export const service = programService;

// value: the exit `security` ends with when no item answers what it was asked, and, alike, when the keychain it was
// pointed at is not there, is no keychain, or is a folder (macOS 26.6.2, attested in T1-VAULT's proof).
const notFound = 44;

// value: what `security show-keychain-info` answers of a keychain that is there and locked: its exit and its words,
// together (macOS 26.6.2, attested in T1-VAULT's proof); one that is there and open answers 0.
const locked = 36;
const lockedSaid = 'User interaction is not allowed.';

// value: the longest line `security -i` reads whole, its newline included, as macOS 26 was measured to read it
// (4097 bytes read whole, 4098 split in two commands); a longer line is never written.
const longest = 4096;

// value: the most items one forgetting takes, so a keychain that never says it is empty still ends the loop.
const most = 4096;

// value: the most bytes kept of what `security` says, and of a value it reads back.
const said = 64 * 1024;
const read = 1024 * 1024;

// value: the letters of an item's name, which a line of `security -i` reads as one word.
const itemName = /^[A-Za-z0-9][A-Za-z0-9._-]*$/u;

const encoder = new TextEncoder();

// value: a value as `security` was handed it: in clear, and as it was told on the line; nothing for an act that tells
// none.
type Told = { readonly plain: Uint8Array; readonly told: string };

const nothing: Told = { plain: new Uint8Array(), told: '' };

function quoted(path: string): string {
    return `"${path}"`;
}

// invariant: what `security` said of a refusal is said only once the value, in clear and as it was told, is taken out
// of it, then screened: a tool that writes back the line it was given, or a part of it, still says no secret.
function refused(act: string, item: string, ran: Ran, { plain, told }: Told): Error {
    const words = screened(ran.errors.trim(), plain, told);
    return new Error(
        `the keychain refused to ${act} ${item} (exit ${String(ran.exit)}): ${words === '' ? 'no word' : words}`,
    );
}

// value: the bytes a text of base64 holds, read as Go's strict standard encoding reads them: a line break anywhere is
// skipped, the padding is whole, and the bits past the last byte are zero; anything else holds none.
function decoded(text: string): Uint8Array | undefined {
    const whole = text.replaceAll(/[\r\n]/gu, '');
    if (whole.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/u.test(whole)) {
        return undefined;
    }
    const bytes = Uint8Array.from(Buffer.from(whole, 'base64'));
    return Buffer.from(bytes).toString('base64') === whole ? bytes : undefined;
}

function same(one: Uint8Array | undefined, other: Uint8Array): boolean {
    return one?.length === other.length && one.every((byte, at) => byte === other[at]);
}

// value: the keychain of this Mac in one file, reached through the one door by `security` alone, with an empty
// environment, every item under the program's own service.
export class File implements Keychain {
    readonly #path: string;
    readonly #runner: Runner;
    readonly #clock: Timer;

    constructor(runner: Runner, path: string, clock: Timer) {
        this.#runner = runner;
        this.#path = path;
        this.#clock = clock;
    }

    async #run(context: Context, command: Omit<Command, 'env' | 'program'>): Promise<Ran> {
        const ran = await this.#bounded(
            context,
            { ...command, env: [], program: security },
            nothing,
        );
        if (ran.exit === locked) {
            throw keychainLocked.of(this.#path);
        }
        return ran;
    }

    // invariant: every run of `security` is bounded: one still going at the bound is ended, through the runner, which
    // ends a program whose context is cancelled, and the act fails closed as a locked keychain, whatever the run said,
    // so no prompt it drew is left open and no act waits on one (PLAN-TS amendment 84).
    async #bounded(context: Context, command: Command, { plain, told }: Told): Promise<Ran> {
        const [bounded, cancel] = withCancel(context);
        const done = new AbortController();
        const timed = (async (): Promise<boolean> => {
            await this.#clock.timer(this.#clock.now() + bound, done.signal);
            if (done.signal.aborted) {
                return false;
            }
            cancel();
            return true;
        })();
        let ran: Ran | undefined;
        let failure: unknown;
        try {
            ran = await this.#runner.run(bounded, command);
        } catch (error) {
            failure = error;
        }
        done.abort();
        const late = await timed;
        cancel();
        if (late) {
            throw keychainLocked.of(this.#path);
        }
        if (ran === undefined) {
            throw unchained(failure, plain, told);
        }
        return ran;
    }

    // invariant: a value is told to `security` on its standard input, in its interactive mode, never in its arguments,
    // where any process of this Mac reads them. It is kept as the base64 of its bytes, so a value of any byte, a newline
    // or a quote included, is one word of the line and is read back whole; a line past what `security` reads whole is
    // never written, since it would act on its first part. The value is read back once kept, so a line `security` took
    // and did not act on is no keep.
    async keep(context: Context, item: string, value: Value): Promise<void> {
        this.#sound(item);
        const plain = value.reveal() ?? new Uint8Array();
        if (plain.length === 0) {
            throw new Error('the keychain keeps no blank value');
        }
        const told = Buffer.from(plain).toString('base64');
        const line = `add-generic-password -U -s ${service} -a ${item} -l ${item} -w ${told} ${quoted(this.#path)}\n`;
        const size = encoder.encode(line).length;
        if (size > longest) {
            const room = Math.trunc((longest - (size - told.length)) / 4) * 3;
            throw new Error(
                `the value of ${item} is too long for the keychain: ${String(plain.length)} bytes, past the ${String(room)} that one line of security holds here`,
            );
        }
        const ran = await this.#bounded(
            context,
            {
                args: ['-i'],
                env: [],
                input: hold(item, encoder.encode(line)),
                most: said,
                program: security,
            },
            { plain, told },
        );
        if (ran.exit === locked) {
            throw keychainLocked.of(this.#path);
        }
        if (ran.exit !== 0 || ran.errors.trim() !== '') {
            throw refused('keep', item, ran, { plain, told });
        }
        const readBack = await this.open(context, item);
        if (!same(readBack.reveal(), plain)) {
            throw new Error(`the keychain did not keep ${item}`);
        }
    }

    // invariant: the value is read from the output of `security`, never from its errors, and nothing of that output is
    // ever said: an item that is not the base64 of a value says so with its name alone.
    async open(context: Context, item: string): Promise<Value> {
        this.#sound(item);
        const ran = await this.#run(context, {
            args: ['find-generic-password', '-s', service, '-a', item, '-w', this.#path],
            most: read,
        });
        if (ran.exit === notFound) {
            await this.#there(context);
            throw new Error(`the keychain holds no ${item}`);
        }
        if (ran.exit !== 0) {
            throw refused('open', item, ran, nothing);
        }
        const plain = decoded(ran.output.replace(/\n$/u, ''));
        if (plain === undefined || plain.length === 0) {
            throw new Error(`the item ${item} of the keychain was not kept by the vault`);
        }
        return hold(item, plain);
    }

    // invariant: an item already gone is dropped, from a keychain that is there.
    async drop(context: Context, item: string): Promise<void> {
        this.#sound(item);
        const ran = await this.#run(context, {
            args: ['delete-generic-password', '-s', service, '-a', item, this.#path],
            most: said,
        });
        if (ran.exit === notFound) {
            await this.#there(context);
            return;
        }
        if (ran.exit !== 0) {
            throw refused('drop', item, ran, nothing);
        }
    }

    // invariant: each item of the program's service is deleted, one at a time, until `security` finds none in a keychain
    // that is there; an item of another service is never named, so never reached.
    async forget(context: Context): Promise<number> {
        this.#sound(service);
        for (let forgotten = 0; forgotten < most; forgotten += 1) {
            const ran = await this.#run(context, {
                args: ['delete-generic-password', '-s', service, this.#path],
                most: said,
            });
            if (ran.exit === notFound) {
                await this.#there(context);
                return forgotten;
            }
            if (ran.exit !== 0) {
                throw refused('forget', service, ran, nothing);
            }
        }
        throw new Error(`the keychain still holds items of ${service} after ${String(most)}`);
    }

    // invariant: exit 44 is read as "no item" only of a keychain that is there: `security` answers it alike for a file
    // that is missing, that is no keychain, or that is a folder, so the keychain is asked whether it is one, which names
    // no item and no service. Only an answer 0, or 36 with its words, of a keychain locked, is one that is there.
    async #there(context: Context): Promise<void> {
        const ran = await this.#bounded(
            context,
            { args: ['show-keychain-info', this.#path], env: [], most: said, program: security },
            nothing,
        );
        if (ran.exit === 0 || (ran.exit === locked && ran.errors.includes(lockedSaid))) {
            return;
        }
        const words = kept(ran.errors.trim());
        throw new Error(
            `no keychain is at ${this.#path} (exit ${String(ran.exit)}): ${words === '' ? 'no word' : words}`,
        );
    }

    // invariant: the keychain is one file named by its whole path, which holds no quote and no backslash, since the line
    // told to `security -i` wraps it in quotes and how that tool reads an escape inside them is not proved; and an item
    // is one word, so no line and no argument reaches another keychain of this Mac or reads as an option.
    #sound(item: string): void {
        if (!this.#path.startsWith('/') || /[\n\r\0"\\]/u.test(this.#path)) {
            throw new Error('the keychain is no whole path');
        }
        if (!itemName.test(item)) {
            throw new Error(`the item ${JSON.stringify(kept(item))} is no name of the keychain`);
        }
    }
}
