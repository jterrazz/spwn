import { isDeepStrictEqual } from 'node:util';

import { tooLarge } from '../../../../engine/system/contract/errors.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Block } from '../../../../plugin/block.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { badValue, damaged, deletedBlock, notApplied, ownersBlock } from '../../contract/errors.ts';
import { absent, already, deleted, find, marks, owners, put, take } from '../domain/block.ts';
import type { Mark, Outcome } from '../domain/block.ts';
import type { HomeFiles } from './gateway/contract.ts';
import { encoder, managedText, most, read } from './text.ts';
import type { Change } from './text.ts';
import { unread } from './ways.ts';

// value: the blocks a value of an effect keeps, a value it does not take refused in its words.
function blocksOf(
    effect: Effect,
    value: string,
    refusal: typeof badValue,
    subject: string,
): readonly Block[] {
    try {
        return effect.blocks?.(value) ?? [];
    } catch (error) {
        throw refusal.because(subject, error);
    }
}

function mark(effect: Effect, block: Block): Mark {
    return { comment: block.comment, name: effect.name, space: 'setting' };
}

function lines(given: readonly string[]): string {
    return given.length === 0 ? '' : `${given.join('\n')}\n`;
}

async function write(context: Context, home: HomeFiles, c: Change): Promise<void> {
    const slash = c.block.file.lastIndexOf('/');
    if (slash !== -1 && !c.there) {
        await home.make(context, c.block.file.slice(0, slash));
    }
    await home.write(context, c.block.file, {
        data: encoder.encode(c.is),
        mode: c.block.mode,
        seen: c.seen,
    });
    c.wrote = true;
}

// invariant: a file written before a failure is put back as it was read, held against what is there now; a file the
// write made is removed. What cannot be put back is left, and the failure that stopped the value is the one said.
export async function undo(
    context: Context,
    home: HomeFiles,
    done: readonly Change[],
): Promise<void> {
    for (const c of done.filter((one) => one.wrote)) {
        try {
            const now = await home.read(context, c.block.file, most);
            if (managedText(now.bytes) !== c.is) {
                continue;
            }
            await (c.there
                ? home.write(context, c.block.file, {
                      data: encoder.encode(c.was),
                      mode: c.block.mode,
                      seen: now.seen,
                  })
                : home.remove(context, c.block.file, now.seen));
        } catch {
            continue;
        }
    }
}

// value: where the blocks of a value are written: the door of the home, and the context of the call.
export type At = { readonly context: Context; readonly home: HomeFiles };

async function readAll(
    { context, home }: At,
    effect: Effect,
    blocks: readonly Block[],
): Promise<readonly Change[]> {
    const changes: Change[] = [];
    for (const block of blocks) {
        try {
            changes.push(await read(context, home, block));
        } catch (error) {
            throw unread(effect.name, block.file, error);
        }
    }
    return changes;
}

// value: what a value of an effect is handed beside it: the value it was last kept at, when one was kept.
export type Last = { readonly held: boolean; readonly last: string };

// value: what a review read before a change was approved: the value kept then, and the blocks it found.
export type Reviewed = Last & { readonly changes?: readonly Change[] | undefined };

function judged(effect: Effect, c: Change, judge: () => readonly [string, Outcome]): void {
    const subject = `${effect.name}: ${c.block.file}`;
    try {
        const [is, outcome] = judge();
        c.is = is;
        c.outcome = outcome;
    } catch (error) {
        throw damaged.because(subject, error);
    }
    try {
        if (c.was !== c.is && managedText(encoder.encode(c.is)) !== c.is) {
            throw new Error('managed text must be valid Unicode');
        }
    } catch (error) {
        throw badValue.because(subject, error);
    }
}

// value: what a review of one block showed: the block it writes or takes, what the file held between its markers, and
// what becomes of it. The lines around it are the owner's, and no part of the change.
function facts(effect: Effect, c: Change): readonly unknown[] {
    const { body, there } = find(c.was, mark(effect, c.block));
    return [c.block.file, c.block.mode, c.block.comment, c.block.lines, c.outcome, there, body];
}

// invariant: a reviewed change is written only while every block of it is still what the review read, found again in
// the version of the file the door then holds the write against.
function unmoved(effect: Effect, now: readonly Change[], reviewed?: readonly Change[]): void {
    if (
        reviewed !== undefined &&
        !isDeepStrictEqual(
            now.map((c) => facts(effect, c)),
            reviewed.map((c) => facts(effect, c)),
        )
    ) {
        throw notApplied.of(`${effect.name}: its block changed since the plan was made`);
    }
}

// invariant: check every block before writing. A failed write rolls back earlier writes.
export async function land(
    at: At,
    effect: Effect,
    value: string,
    last: Reviewed,
): Promise<readonly [readonly string[], readonly Change[]]> {
    const changes = await placement(at, effect, value, last);
    unmoved(effect, changes, last.changes);
    return [await carried(at, effect, changes, 'land'), changes];
}

// invariant: a file its door would not write is refused as it is planned, never once its plan runs.
function fits({ home }: At, effect: Effect, c: Change): void {
    if (encoder.encode(c.is).length > (home.most ?? most)) {
        throw unread(effect.name, c.block.file, tooLarge.of(c.block.file));
    }
}

export async function placement(
    at: At,
    effect: Effect,
    value: string,
    last: Last,
): Promise<readonly Change[]> {
    const blocks = blocksOf(effect, value, badValue, `${effect.name}=${value}`);
    const wrote = new Map<string, readonly string[]>();
    if (last.held) {
        try {
            for (const block of effect.blocks?.(last.last) ?? []) {
                wrote.set(block.file, block.lines);
            }
        } catch {
            wrote.clear();
        }
    }
    for (const block of blocks) {
        const unsound = block.sound();
        if (unsound !== undefined) {
            throw notApplied.because(effect.name, unsound);
        }
        if (block.lines.some((line) => marks(block.comment, line))) {
            throw badValue.of(
                `${effect.name}: a line of it reads as a marker of a block of Spwn's`,
            );
        }
    }
    const changes = await readAll(at, effect, blocks);
    for (const c of changes) {
        const previous = wrote.get(c.block.file);
        judged(effect, c, () =>
            put(
                c.was,
                mark(effect, c.block),
                lines(c.block.lines),
                previous === undefined ? undefined : lines(previous),
            ),
        );
        if (c.outcome === owners) {
            throw ownersBlock.of(`${effect.name}: ${c.block.file}`);
        }
        if (c.outcome === deleted) {
            throw deletedBlock.of(`${effect.name}: ${c.block.file}`);
        }
        fits(at, effect, c);
    }
    return changes;
}

// invariant: only matching blocks are taken back. Edited or deleted blocks are left and reported.
export async function takeBack(
    at: At,
    effect: Effect,
    value: string,
    reviewed?: readonly Change[],
): Promise<readonly string[]> {
    const changes = await withdrawal(at, effect, value);
    unmoved(effect, changes, reviewed);
    return await carried(at, effect, changes, 'take');
}

export async function withdrawal(
    at: At,
    effect: Effect,
    value: string,
): Promise<readonly Change[]> {
    const blocks = blocksOf(effect, value, notApplied, effect.name);
    const changes = await readAll(at, effect, blocks);
    for (const c of changes) {
        judged(effect, c, () => take(c.was, mark(effect, c.block), lines(c.block.lines)));
    }
    return changes;
}

export function said(c: Change, how: 'land' | 'take'): string | undefined {
    if (how === 'land') {
        return c.outcome === already
            ? `the block of ${c.block.file} is already as Spwn writes it`
            : undefined;
    }
    if (c.outcome === owners) {
        return `leave the block of ${c.block.file}, which the owner edited, so what it holds still works`;
    }
    if (c.outcome !== absent) {
        return undefined;
    }
    const there = new Set(c.was.split(/\r?\n/u));
    return c.block.lines.some((line) => there.has(line))
        ? `find no block in ${c.block.file}, but a line of it is still there without its markers and still works: delete that line yourself to take it out`
        : `find no block in ${c.block.file}`;
}

async function carried(
    { context, home }: At,
    effect: Effect,
    changes: readonly Change[],
    how: 'land' | 'take',
): Promise<readonly string[]> {
    const did: string[] = [];
    for (const [index, c] of changes.entries()) {
        const left = said(c, how);
        if (left !== undefined) {
            did.push(left);
            continue;
        }
        try {
            await write(context, home, c);
        } catch (error) {
            await undo(context, home, changes.slice(0, index));
            throw unread(effect.name, c.block.file, error);
        }
        did.push(
            how === 'land'
                ? `write the block of ${c.block.file}`
                : `take the block of ${c.block.file} back`,
        );
    }
    return did;
}
