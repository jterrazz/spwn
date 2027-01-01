import { calledBy } from '@spwn/core/kernel/call/caller';
import { marshal } from '@spwn/core/kernel/call/json';
import {
    recordedOutput,
    recordedPart,
    recordedTarget,
} from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Book } from '@spwn/core/kernel/record/record';
import { unfit } from '@spwn/core/kernel/record/record';
import { managerText, screen, withheldOutput } from '@spwn/core/kernel/secret/screen';

import { document, lines, unread } from '../../contract/journal.ts';
import type { Detail, Line, ShowInput, Shown, Stored } from '../../contract/journal.ts';
import { metadataOf, safe, sentenceLimit, targetLimit } from './asked.ts';
import type { AskedLines } from './asked.ts';
import { forgotten, keyOf, lineOf, oldest, stamped } from './line.ts';

// value: how many appends pass between two passes that forget what the journal no longer keeps.
const every = 256;

// value: how many ranks one instant holds: the width of the rank in a key.
const ranks = 1_000_000;

const partLimit = 128;

// invariant: remove unsafe fields from the copy without reordering the fields the command prints.
function shown(line: Stored): Line {
    const { took, ...rest } = line;
    if (!safe(rest.target, targetLimit)) {
        delete rest.target;
    }
    if (!safe(rest.part, partLimit)) {
        delete rest.part;
    }
    if (!safe(rest.sentence, sentenceLimit)) {
        delete rest.sentence;
    }
    return took === undefined ? rest : { ...rest, took: Number(took) };
}

function endedAt(line: { readonly at: string }): number {
    return Date.parse(line.at.replace(/(?<millis>\.\d{3})\d+/u, '$<millis>'));
}

const shortEscapes: Readonly<Record<string, string>> = {
    b: '0008',
    t: '0009',
    n: '000a',
    f: '000c',
    r: '000d',
};

// invariant: encode JSON escapes as units so a literal backslash stays literal. The record reader also
// invariant: treats raw C1 and Unicode breaks specially. A lone surrogate remains escaped until validation.
function encoded(line: Stored): string {
    const { at, call, outcome, failure, output, actor, rule, took } = line;
    return JSON.stringify({
        kind: document.kind,
        at,
        call,
        outcome,
        failure,
        sentence: line.sentence,
        target: line.target,
        part: line.part,
        output,
        actor,
        rule,
        took,
    }).replaceAll(/\\.|[\p{Cc}\uFFFE\uFFFF\u2028\u2029<>&]/gu, (word) => {
        if (word.startsWith('\\')) {
            const short = shortEscapes[word.charAt(1)];
            return short === undefined ? word : String.raw`\u` + short;
        }
        return String.raw`\u` + (word.codePointAt(0) ?? 0).toString(16).padStart(4, '0');
    });
}

function sameReason(read: Stored, line: Stored): boolean {
    return (
        read.sentence === line.sentence &&
        read.target === line.target &&
        read.part === line.part &&
        read.failure === line.failure
    );
}

function readable(text: string, line: Stored): boolean {
    const [read, , refusals] = document.parse(lines.name, new TextEncoder().encode(text));
    return (
        refusals.length === 0 &&
        read?.output === line.output &&
        read?.at === line.at &&
        read.call === line.call &&
        read.outcome === line.outcome &&
        read.actor === line.actor &&
        read.rule === line.rule &&
        read.took === line.took &&
        sameReason(read, line)
    );
}

function written(line: Stored, raw: string): string {
    const text = encoded(line);
    if (screen(text)[1]) {
        throw unfit.of(`${lines.name}: a line holds the shape of a secret`);
    }
    if (raw === '') {
        return text;
    }
    const candidate = { ...line, output: managerText(raw) };
    const withOutput = encoded(candidate);
    return screen(withOutput)[1] || !readable(withOutput, candidate)
        ? encoded({ ...line, output: withheldOutput })
        : withOutput;
}

function description(context: Context, sentence: string | undefined) {
    const part = recordedPart(context);
    return {
        ...metadataOf(recordedTarget(context), sentence),
        ...(safe(part, partLimit) ? { part } : {}),
    };
}

const omitted = 'Manager output omitted to fit this reply.';
// invariant: the newest lines of machines that fit beside every other line, so none of them makes the journal unreadable.
function beside(asked: readonly Line[], left: number): readonly Line[] {
    let room = left;
    return asked.toReversed().filter((line) => {
        room -= encodedSize(line) + 1;
        return room >= 0;
    });
}

const encodedSize = (value: unknown): number => new TextEncoder().encode(marshal(value)).length;

// invariant: reserve space for every act and damaged key before including whole transcripts, newest first.
// invariant: the six MiB budget leaves room for the reply envelope on an eight MiB socket.
function bounded(acts: readonly Line[], asked: readonly Line[], damaged: readonly string[]): Shown {
    const summaries = acts.map((line) =>
        line.output === undefined ? line : { ...line, output: omitted },
    );
    let left = 6 * 1024 * 1024 - encodedSize({ lines: summaries, damaged });
    if (left < 0) {
        throw unread.of(
            'the journal metadata exceeds the reply limit. Narrow the period with --since',
        );
    }
    const machines = beside(asked, left);
    left -= machines.reduce((size, line) => size + encodedSize(line) + 1, 0);
    const marker = encodedSize(omitted);
    for (let i = acts.length - 1; i >= 0; i -= 1) {
        const act = acts[i];
        if (act?.output === undefined) {
            continue;
        }
        const extra = encodedSize(act.output) - marker;
        if (extra > left) {
            break;
        }
        summaries[i] = act;
        left -= extra;
    }
    return {
        lines:
            machines.length === 0
                ? summaries
                : [...summaries, ...machines.toReversed()].toSorted(
                      (one, other) => endedAt(one) - endedAt(other),
                  ),
        damaged,
    };
}

function detailed(detail: Detail | undefined) {
    return {
        ...(detail === undefined ? {} : { actor: detail.actor }),
        ...(detail?.took === undefined ? {} : { took: String(detail.took) }),
        ...(detail?.rule === undefined ? {} : { rule: detail.rule }),
    };
}

// value: the journal on the store it is handed, read on the clock it is handed.
export class Journal {
    readonly #asked: AskedLines;
    readonly #book: Book<Stored>;
    readonly #now: () => Date;
    #appended = 0;

    constructor(given: {
        readonly asked: AskedLines;
        readonly book: Book<Stored>;
        readonly now: () => Date;
    }) {
        this.#asked = given.asked;
        this.#book = given.book;
        this.#now = given.now;
    }

    // invariant: an act is one row, added and never rewritten, and a line that holds a shape of a secret is refused
    // before it is written, so no memory ever keeps one. The first append of a process, then one in `every`, forgets
    // what the journal no longer keeps, so it never grows past its bound by more than `every` lines.
    async keep(context: Context, name: string, ended: unknown, detail?: Detail): Promise<void> {
        const now = this.#now();
        if (Number.isNaN(now.getTime())) {
            throw unfit.of(`${lines.name}: the clock tells no date`);
        }
        const line = lineOf(now, name, ended);
        if (line === undefined) {
            return;
        }
        const caller = calledBy(context);
        if (caller !== undefined) {
            await this.#asked.keep(context, { caller, detail, line, now });
            return;
        }
        const { at, call, failure, outcome, sentence } = line;
        const stored: Stored = {
            at,
            call,
            outcome,
            ...(failure === undefined ? {} : { failure }),
            ...detailed(detail),
            ...description(context, sentence),
        };
        const text = written(stored, detail?.rule === undefined ? recordedOutput(context) : '');
        const pass = this.#appended;
        this.#appended += 1;
        await this.#added(context, now, pass, new TextEncoder().encode(text));
        if (pass % every === 0) {
            await this.#forget(context, now);
        }
    }

    // invariant: a row is written under the first rank of its instant that no row holds, in the one step that reads the
    // key and writes it, so two processes that end an act at one instant keep both rows, never one over the other.
    async #added(context: Context, now: Date, from: number, bytes: Uint8Array): Promise<void> {
        for (let tried = 0; tried < ranks; tried += 1) {
            if (await this.#book.insert(context, keyOf(now, from + tried), bytes)) {
                return;
            }
        }
        throw unfit.of(`${lines.name}: no rank is free at ${stamped(now)}`);
    }

    async #forget(context: Context, now: Date): Promise<void> {
        const keys = await this.#book.keys(context);
        for (const key of forgotten(now, keys.toSorted())) {
            await this.#book.delete(context, key);
        }
    }

    async runs(context: Context): Promise<readonly Line[]> {
        const [entries] = await this.#book.list(context);
        return entries
            .filter((entry) => entry.document.rule !== undefined)
            .map(({ document: row }) => shown(row));
    }

    async show(context: Context, input: ShowInput): Promise<Shown> {
        const from = oldest(this.#now(), input.since);
        const newer = (line: { readonly at: string }) => !(endedAt(line) < from.getTime());
        const reads = [this.#book.list(context), this.#asked.show(context)] as const;
        const [[entries, damaged], [asked, lost]] = await Promise.all(reads).catch(
            (error: unknown) => {
                throw unread.because('the journal', error);
            },
        );
        return bounded(
            entries
                .map((entry) => entry.document)
                .filter(newer)
                .map(shown),
            asked.filter(newer),
            [...damaged, ...lost],
        );
    }
}
