import { noFile, noFolder } from '../../../../engine/system/contract/errors.ts';
import type { Files, Seen } from '../../../../engine/system/contract/files.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import type { Block } from '../../../../plugin/block.ts';
import type { Effect } from '../../../../plugin/plugin.ts';
import { badValue, damaged, deletedBlock, notApplied, ownersBlock } from '../../contract/errors.ts';
import { absent, already, deleted, owners, put, take } from '../domain/block.ts';
import type { Mark, Outcome } from '../domain/block.ts';

// value: the bound of a file of the home a block is written in.
const most = 1_048_576;

// value: one file a block changes: what was read of it, and what it holds once the block is in or out.
type Change = {
    readonly block: Block;
    readonly was: string;
    readonly seen: Seen;
    readonly there: boolean;
    is: string;
    outcome: Outcome | undefined;
    wrote: boolean;
};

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

// value: whether the door said the name is not there, the file or a folder on its way.
function missing(error: unknown): boolean {
    const code = held(error)?.mode.code;
    return code === noFile.code || code === noFolder.code;
}

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const encoder = new TextEncoder();

async function read(context: Context, home: Files, block: Block): Promise<Change> {
    const empty = { block, is: '', outcome: undefined, wrote: false };
    try {
        const got = await home.read(context, block.file, most);
        const was = decoder.decode(got.bytes);
        if (was.includes('\u0000')) {
            throw new Error('opaque content cannot be edited as managed text');
        }
        return { ...empty, seen: got.seen, there: true, was };
    } catch (error) {
        if (missing(error)) {
            return { ...empty, seen: { sum: '', there: false }, there: false, was: '' };
        }
        throw error;
    }
}

async function write(context: Context, home: Files, c: Change): Promise<void> {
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
export async function undo(context: Context, home: Files, done: readonly Change[]): Promise<void> {
    for (const c of done.filter((one) => one.wrote)) {
        try {
            const now = await home.read(context, c.block.file, most);
            if (decoder.decode(now.bytes) !== c.is) {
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
export type At = { readonly context: Context; readonly home: Files };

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
            throw notApplied.because(`${effect.name}: ${block.file}`, error);
        }
    }
    return changes;
}

// value: what a value of an effect is handed beside it: the value it was last kept at, when one was kept.
export type Last = { readonly held: boolean; readonly last: string };

function judged(effect: Effect, c: Change, judge: () => readonly [string, Outcome]): void {
    try {
        [c.is, c.outcome] = judge();
    } catch (error) {
        throw damaged.because(`${effect.name}: ${c.block.file}`, error);
    }
}

// invariant: check every block before writing. A failed write rolls back earlier writes.
export async function land(
    at: At,
    effect: Effect,
    value: string,
    last: Last,
): Promise<readonly [readonly string[], readonly Change[]]> {
    const changes = await placement(at, effect, value, last);
    return [await carried(at, effect, changes, 'land'), changes];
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
    }
    return changes;
}

// invariant: only matching blocks are taken back. Edited or deleted blocks are left and reported.
export async function takeBack(at: At, effect: Effect, value: string): Promise<readonly string[]> {
    return await carried(at, effect, await withdrawal(at, effect, value), 'take');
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

function said(c: Change, how: 'land' | 'take'): string | undefined {
    if (how === 'land') {
        return c.outcome === already
            ? `the block of ${c.block.file} is already as Spwn writes it`
            : undefined;
    }
    if (c.outcome === owners) {
        return `leave the block of ${c.block.file}, which the owner edited`;
    }
    return c.outcome === absent ? `find no block in ${c.block.file}` : undefined;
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
            throw notApplied.because(`${effect.name}: ${c.block.file}`, error);
        }
        did.push(
            how === 'land'
                ? `write the block of ${c.block.file}`
                : `take the block of ${c.block.file} back`,
        );
    }
    return did;
}

export type { Change };
