import { loginOf, told } from '@spwn/core/engine/engine';
import type { Command, Ran } from '@spwn/core/engine/system/contract';
import type { Handler } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { serve as answer, remote } from '@spwn/core/kernel/command/wire';
import { given } from '@spwn/core/kernel/confirmation/confirmation';
import { background } from '@spwn/core/kernel/confirmation/context';
import { held as heldFailure } from '@spwn/core/kernel/failure/failure';
import type { FailureError } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';
import { inProcess } from '@spwn/core/kernel/record/process';
import type { Value } from '@spwn/core/kernel/secret/value';
import { compose as journalOf } from '@spwn/primitives/journal';

import { guarded, One } from '../../guarded.ts';
import { kept } from './ground.ts';
import { act, failing, inner, joined, leaked, securityOf, settled, watch } from './specimens.ts';

const decoder = new TextDecoder();

// value: a `security` that says back on its errors what it was told, as the real one does with a line it splits: the
// whole line, the value as it was told in two pieces, and the value in clear, each with an exit that refuses.
function tellers(key: Value): readonly ((command: Command) => Ran)[] {
    const plain = key.reveal() ?? new Uint8Array();
    const based = Buffer.from(plain).toString('base64');
    const half = Math.trunc(based.length / 2);
    const first = based.slice(0, half);
    const second = based.slice(half);
    return [
        (command) => ({
            errors: `security: unknown command "${decoder.decode(command.input?.reveal())}": returned 1\n`,
            exit: 1,
            output: '',
        }),
        () => ({
            errors: `security: unknown command "${first}"\nsecurity: unknown command "${second}"\n`,
            exit: 1,
            output: '',
        }),
        () => ({ errors: `add-generic-password: ${decoder.decode(plain)}\n`, exit: 2, output: '' }),
    ];
}

// value: a clock whose timer reaches its time only once it is called off, so no run of `security` is cut short.
const unhurried = {
    now: (): number => 0,
    timer: async (_at: number, cancelled?: AbortSignal): Promise<void> => {
        const { promise, resolve } = Promise.withResolvers<undefined>();
        cancelled?.addEventListener('abort', () => {
            resolve(undefined);
        });
        await promise;
    },
};

function wordsOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

// value: the refusals of the keychain the engine opens, kept under a `security` of each teller, joined in one error.
async function keychained(key: Value): Promise<Error> {
    const refused: string[] = [];
    for (const says of tellers(key)) {
        const keys = loginOf(securityOf(says), unhurried)('/keychains/login.keychain-db');
        const ended = await settled(keys.keep(background(), 'vault.deploy-token', key));
        if (ended !== undefined) {
            refused.push(wordsOf(ended));
        }
    }
    return new Error(refused.join('\n'));
}

// value: every place a call puts a secret it holds as a value: the subject of its failure, the words of its cause, a
// failure its cause holds, its answer, the documents of a watch and the failure it ends on, a slip of the code that
// holds the value or says its clear bytes, and the refusal of the keychain. Every call but the watch is an act.
export function holding(key: Value): readonly Handler[] {
    const noted = { key, note: 'signed in' };
    const shown = String(key);
    const spoken = `${shown}, ${key.toString()}, ${JSON.stringify(key)}, ${Bun.inspect(noted)} and ${JSON.stringify(noted)}`;
    return [
        failing('subject', () => leaked.of(`signed with ${shown}`)),
        failing('cause', () => leaked.because('the step', new Error(`the tool said ${spoken}`))),
        failing('held', () => {
            const within = inner.because(shown, new Error(Bun.inspect(noted)));
            return leaked.because(
                'the step',
                new Error(`asked twice: ${within.message}`, { cause: within }),
            );
        }),
        act('answer', async () => await Promise.resolve(noted)),
        watch('progress', async (_context, each) => {
            each(noted);
            await Promise.reject(leaked.of(Bun.inspect(noted)));
        }),
        failing('panics', () => new TypeError('the specimen broke', { cause: noted })),
        failing('spills', () => new RangeError(`signed with ${decoder.decode(key.reveal())}`)),
        act('keychain', async () => {
            throw leaked.because('the keychain', await keychained(key));
        }),
    ];
}

// value: every word a failure says, as a reader reads it: its sentence, its subject, the words of its cause, and the
// same of each failure its cause holds.
function said(error: unknown): string {
    if (error === undefined) {
        return '';
    }
    const all: string[] = [];
    for (let at: FailureError | undefined = from(error); at !== undefined;) {
        all.push(at.error(), at.subject, at.said());
        const cause = at.unwrap();
        at = cause === undefined ? undefined : heldFailure(cause);
    }
    return all.join(' | ');
}

// value: the calls, asked of the engine in another process: each connection served on the other end, every byte the
// engine writes on it handed to `wrote`.
function across(
    handlers: readonly Handler[],
    wrote: (bytes: Uint8Array) => void,
): readonly Handler[] {
    return handlers.map((handler) =>
        remote(handler.meta(), async () => {
            const [here, there] = joined();
            const writing = (bytes: Uint8Array): void => {
                wrote(bytes);
                there.write(bytes);
            };
            void (async (): Promise<void> => {
                await settled(answer(background(), { read: there.read, write: writing }, handlers));
                there.close();
            })();
            return await Promise.resolve(here);
        }),
    );
}

// value: what one call read back, and what a face is handed of it, asked by its words with the word given to an act.
async function asked(one: Handler, calls: readonly Handler[]): Promise<readonly string[]> {
    const documents: string[] = [];
    let failed: unknown;
    let out: unknown;
    try {
        out = await one.invoke(given(background()), '{}', (document) => {
            documents.push(Bun.inspect(document));
        });
    } catch (error) {
        failed = error;
    }
    const named = one.meta().name.split('.');
    const words = one.meta().confirms ? [...named, '--yes'] : named;
    const [, answered, refused] = await new Program({ calls, name: 'spwn' }).told(
        background(),
        words,
    );
    return [Bun.inspect(out), said(failed), documents.join(' | '), `${answered} | ${refused}`];
}

// value: what every surface carried after each call was asked, through the engine as it serves: by name across a
// connection, then by its words as a face asks it, each act journaled and handed as one that ran long.
export async function surfaces(
    calls: readonly Handler[],
): Promise<Readonly<Record<string, string>>> {
    const log = kept();
    let wire = '';
    const shelf = inProcess();
    const journal = journalOf(shelf, () => new Date('2026-11-30T09:00:00Z'));
    const notices: string[] = [];
    const handlers = guarded(new One(), background(), {
        calls,
        ended: (name, _took, error) => {
            const notice = told(name, 3_600_000, error);
            if (notice !== undefined) {
                notices.push(JSON.stringify(notice));
            }
        },
        keep: journal.keep,
        log,
        now: () => 0,
    });
    const remotes = across(handlers, (bytes) => {
        wire += decoder.decode(bytes);
    });
    const read: (readonly string[])[] = [];
    for (const one of remotes) {
        read.push(await asked(one, remotes));
    }
    const rows = await shelf.all(background());
    const lines = rows.map((row) => `${row.store} ${row.key} ${decoder.decode(row.document)}`);
    const logged = log.lines();
    if (lines.length === 0 || !logged.includes('specimen.subject refused: specimen.leaked')) {
        throw new Error(
            `the journal kept ${JSON.stringify(lines)} and the log ${JSON.stringify(logged)}`,
        );
    }
    if (!notices.some((notice) => notice.includes('specimen.subject failed: specimen.leaked'))) {
        throw new Error(
            `the notices told ${JSON.stringify(notices)}, want one of each act that ended`,
        );
    }
    const column = (at: number): string => read.map((one) => one[at]).join(' | ');
    return {
        "the engine's log": logged,
        'the answer read back': column(0),
        'the documents read back': column(2),
        'the failure read back': column(1),
        'the journal': lines.join('\n'),
        'the notices': notices.join('\n'),
        'the wire': wire,
        'what a face is handed': column(3),
    };
}

// value: whether text holds the secret, in clear or as a JSON string writes it.
export function holds(text: string, plain: string): boolean {
    return text.includes(plain) || text.includes(JSON.stringify(plain).slice(1, -1));
}

// value: the surfaces that carry the secret, by name.
export function carrying(
    carried: Readonly<Record<string, string>>,
    plain: string,
): readonly string[] {
    return Object.entries(carried)
        .filter(([, text]) => holds(text, plain))
        .map(([surface]) => surface)
        .toSorted();
}
