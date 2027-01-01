import { apart } from '../../contract/errors.ts';
import type { Twin } from '../../contract/files.ts';
import type { Answer } from '../../contract/kernel.ts';
import { besides, clean } from '../domain/name.ts';
import { close, opened } from './identity.ts';
import { ownFolder, writeAll } from './named.ts';
import type { Reach } from './reach.ts';

// value: what a verb of the door answered, or that this door has no such verb.
function told<Value>(reach: Reach, name: string, answer: Answer<Value> | undefined): Value {
    return reach.sure(name, answer ?? { errno: reach.door.constants.EOPNOTSUPP });
}

export async function marksOf(reach: Reach, name: string): Promise<readonly string[]> {
    const pair = await opened(reach, name);
    try {
        return told(reach, name, await reach.door.marks?.(pair.file.fd));
    } finally {
        await close(reach, pair);
    }
}

// invariant: the copy is made only where nothing stands, through no link, closed to everyone else until it carries what
// the file carries. The bytes come last, so its date is the one of this write.
export async function twinned(reach: Reach, name: string, { aside, data }: Twin): Promise<void> {
    const parts = clean(aside);
    if (!besides(name, aside)) {
        throw apart.of(`${name} and ${aside}`);
    }
    const pair = await opened(reach, name);
    try {
        ownFolder(reach, await reach.fstat(pair.dir, name), name);
        const { O_CREAT, O_EXCL, O_NOFOLLOW, O_RDWR } = reach.door.constants;
        const how = O_RDWR + O_CREAT + O_EXCL + O_NOFOLLOW;
        const made = await reach.door.openat(pair.dir, parts.at(-1) ?? '', how, 0o600);
        const fd = reach.sure(aside, made);
        try {
            told(reach, name, await reach.door.carry?.(pair.file.fd, fd));
            await writeAll(reach, fd, data, { at: 0, name: aside });
            reach.sure(aside, await reach.kernel.boot.fsync(fd));
        } finally {
            await reach.close(fd);
        }
    } finally {
        await close(reach, pair);
    }
}
