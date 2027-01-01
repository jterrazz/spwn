import type { Caller } from '@spwn/core/kernel/call/caller';
import { recordedTarget } from '@spwn/core/kernel/confirmation/context';
import type { Context } from '@spwn/core/kernel/confirmation/context';
import type { Book } from '@spwn/core/kernel/record/record';
import { unfit } from '@spwn/core/kernel/record/record';
import { screen, sensitiveMetadata } from '@spwn/core/kernel/secret/screen';

import {
    askedDocument,
    askedLines,
    machineActs,
    machineRefusals,
    refusedThen,
} from '../../contract/journal.ts';
import type { Detail, Line, StoredAsked } from '../../contract/journal.ts';
import { forgotten, keyOf, stamped } from './line.ts';
import { saidOf } from './said.ts';

const every = 256;
const ranks = 1_000_000;
export const targetLimit = 64;
export const sentenceLimit = 512;

// value: what a refusal is kept under, before the day it is of, apart from the acts, which are kept under their time.
const refusals = 'refused/';

// invariant: what a machine or a file wrote is kept only short, in plain characters, and when it looks like no secret.
export function safe(value: string | undefined, limit: number): value is string {
    return (
        value !== undefined &&
        value.length > 0 &&
        value.length <= limit * 2 &&
        Array.from(value).length <= limit &&
        !/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(value) &&
        !sensitiveMetadata(value)
    );
}

export function metadataOf(target: string | undefined, sentence: string | undefined) {
    return {
        ...(safe(target, targetLimit) ? { target } : {}),
        ...(safe(sentence, sentenceLimit) ? { sentence } : {}),
    };
}

// value: the name the gate read for the machine, its id when that one is unsafe to show.
function nameOf({ id, name }: Caller): string {
    return [name, id].find((one) => safe(one, targetLimit)) ?? 'a machine';
}

function encoded(line: StoredAsked): Uint8Array {
    const text = JSON.stringify({ kind: askedDocument.kind, ...line });
    if (screen(text)[1]) {
        throw unfit.of(`${askedLines.name}: a line holds the shape of a secret`);
    }
    return new TextEncoder().encode(text);
}

function shown({ times, took, ...line }: StoredAsked): Line {
    return {
        ...line,
        actor: 'machine',
        says: saidOf(line, times),
        ...(times === undefined ? {} : { times: Number(times) }),
        ...(took === undefined ? {} : { took: Number(took) }),
    };
}

const isRefusal = (key: string): boolean => key.startsWith(refusals);

// value: the lines asked by machines, on a store of their own.
export class AskedLines {
    readonly #book: Book<StoredAsked>;
    #appended = 0;

    constructor(book: Book<StoredAsked>) {
        this.#book = book;
    }

    // invariant: the line is the machine's the context names, never one it sent, and holds none of its words but a target
    // that is safe. What it was refused is one line a day for each call and reason, counted.
    async keep(
        context: Context,
        asked: {
            readonly caller: Caller;
            readonly detail: Detail | undefined;
            readonly line: Line;
            readonly now: Date;
        },
    ): Promise<void> {
        const { caller, detail, now } = asked;
        const { at, call, failure, outcome, sentence } = asked.line;
        const line: StoredAsked = {
            at,
            call,
            creation: caller.creation,
            ...(failure === undefined ? {} : { failure }),
            machine: nameOf(caller),
            ...(detail?.needs === undefined ? {} : { needs: detail.needs }),
            outcome,
            ...metadataOf(recordedTarget(context), sentence),
        };
        const pass = this.#appended;
        this.#appended += 1;
        if (outcome === refusedThen) {
            await this.#counted(context, line);
        } else {
            const took = detail?.took === undefined ? {} : { took: String(detail.took) };
            await this.#added(context, { from: pass, now }, encoded({ ...line, ...took }));
        }
        if (pass % every === 0) {
            await this.#forget(context, now);
        }
    }

    async #counted(context: Context, line: StoredAsked): Promise<void> {
        const day = line.at.slice(0, 'YYYY-MM-DD'.length);
        const key = [day, line.creation, line.call, line.failure, line.machine].join('/');
        await this.#book.amend(context, `${refusals}${key}`, (was) => {
            const { target, ...rest } = line;
            return encoded({
                ...rest,
                first: was?.first ?? line.at,
                // invariant: a count over several targets names none.
                ...(target === undefined || (was !== undefined && was.target !== target)
                    ? {}
                    : { target }),
                times: String(Number(was?.times ?? 0) + 1),
            });
        });
    }

    async #added(
        context: Context,
        { from, now }: { readonly from: number; readonly now: Date },
        bytes: Uint8Array,
    ): Promise<void> {
        for (let tried = 0; tried < ranks; tried += 1) {
            if (await this.#book.insert(context, keyOf(now, from + tried), bytes)) {
                return;
            }
        }
        throw unfit.of(`${askedLines.name}: no rank is free at ${stamped(now)}`);
    }

    // invariant: the acts and the refusals are bounded apart, so a machine refused again and again hides no act.
    async #forget(context: Context, now: Date): Promise<void> {
        const held = await this.#book.projectedKeys(context);
        const keys = held.toSorted();
        const days = keys.filter(isRefusal).map((key) => key.slice(refusals.length));
        const gone = [
            ...forgotten(
                now,
                keys.filter((key) => !isRefusal(key)),
                machineActs,
            ),
            ...forgotten(now, days, machineRefusals).map((key) => `${refusals}${key}`),
        ];
        for (const key of gone) {
            await this.#book.delete(context, key);
        }
    }

    async show(
        context: Context,
    ): Promise<readonly [lines: readonly Line[], damaged: readonly string[]]> {
        const [entries, damaged] = await this.#book.list(context);
        const lines = entries.map((entry) => shown(entry.document));
        return [lines.toSorted((one, other) => Date.parse(one.at) - Date.parse(other.at)), damaged];
    }
}
