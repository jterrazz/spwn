import { historyOf, remember } from '../../../../extension/bind.ts';
import type { Machine } from '../../../../extension/machine.ts';
import { strict } from '../../../../extension/strict.ts';
import { keys as keysOf, marshal, marshalMap, Raw } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import {
    applies,
    followed,
    follows,
    project,
    record as recordDocument,
    shares,
} from '../../contract/documents.ts';
import type { Followed, Following } from '../../contract/documents.ts';
import { followsAnother, followsNone } from '../../contract/modes.ts';
import type { Keyed } from './planning.ts';

// invariant: the file a machine follows is the last one remembered for it; none remembered, or the last one empty,
// is none.
export async function lastFollowed(context: Context, machine: Machine): Promise<Followed> {
    const kept = await historyOf(followed, context, machine, follows);
    return kept.at(-1) ?? { file: '' };
}

// value: the source a listing names for a file: its shared source for a Library name that says one, else the project.
export function sourceOf(file: string): string {
    const slash = file.indexOf('/');
    return file.startsWith('@') && slash > 1 ? file.slice(0, slash) : project;
}

// invariant: a file named is the file read; none named is the file the machine follows, and a machine that follows
// none is refused, never handed a file by a default name.
export async function fileOf(context: Context, machine: Machine, named: string): Promise<string> {
    if (named !== '') {
        return named;
    }
    const { file } = await lastFollowed(context, machine);
    if (file === '') {
        throw followsNone.of(machine.name());
    }
    return file;
}

// invariant: a machine that follows a file is given that file alone: another named is refused before it is read.
export async function followedOnly(
    context: Context,
    machine: Machine,
    named: string,
): Promise<string> {
    const { file: followedFile } = await lastFollowed(context, machine);
    if (followedFile !== '' && named !== '' && named !== followedFile) {
        throw followsAnother.of(followedFile);
    }
    return await fileOf(context, machine, named);
}

// invariant: a machine that stops following its file keeps everything it holds: nothing runs on it, nothing is
// removed, and the file is not read.
export async function unfollowed(context: Context, machine: Machine): Promise<Following> {
    const { file: was } = await lastFollowed(context, machine);
    if (was !== '') {
        await remember(context, machine, follows, { file: '' });
        await remember(context, machine, shares, { file: '', sources: {} });
    }
    return { machine: machine.name(), file: '', was };
}

// invariant: the record read for a file is the last one written for that file; another file's, or none, is empty.
// Each key keeps its document as it was written.
export async function recordOf(
    context: Context,
    machine: Machine,
    file: string,
): Promise<ReadonlyMap<string, string>> {
    const written = await machine.history(context, applies);
    const raw = written.at(-1);
    if (raw === undefined || strict(raw, recordDocument).file !== file) {
        return new Map();
    }
    const kept = keysOf(raw)?.findLast((one) => one.key === 'keys')?.raw ?? 'null';
    return new Map((keysOf(kept) ?? []).map((one) => [one.key, one.raw]));
}

// value: what an apply ran of a file: the file, its keys in the order of the plan, and the keys it stopped.
export type Ran = {
    readonly file: string;
    readonly keys: readonly Keyed[];
    readonly stopped: ReadonlySet<string>;
};

// invariant: a key whose planned steps all ran is recorded with the document it applied, or dropped from the record
// when the file no longer holds it; a key with no step, or one whose step failed, keeps what the record said. A key
// whose plan answered the document its record keeps (`recording`) is recorded with that document whenever its plan
// was not stopped, with no step as well, since that document says what it may still take back; an empty one drops it.
export async function keep(context: Context, machine: Machine, ran: Ran): Promise<void> {
    const record = new Map(await recordOf(context, machine, ran.file));
    let moved = false;
    for (const k of ran.keys) {
        if (ran.stopped.has(k.key)) {
            continue;
        }
        if (k.recorded !== undefined) {
            moved ||= (record.get(k.key) ?? '') !== k.recorded;
            if (k.recorded === '') {
                record.delete(k.key);
            } else {
                record.set(k.key, k.recorded);
            }
            continue;
        }
        if (k.steps.length + k.removes.length === 0) {
            continue;
        }
        moved = true;
        if (k.held) {
            record.set(k.key, k.wanted);
        } else {
            record.delete(k.key);
        }
    }
    if (!moved) {
        return;
    }
    const keys = new Raw(marshalMap(record));
    await machine.remember(context, applies, marshal({ file: ran.file, keys }));
}
