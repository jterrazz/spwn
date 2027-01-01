import type { Opened } from '../../contract/ports.ts';
import { addressed } from '../domain/address.ts';
import { placed } from '../domain/filesystem.ts';
import { inside, sourceNamed } from '../domain/name.ts';
import type { Source } from './gateway/gateways.ts';

// value: whether a source is a folder the owner opened, and not a repository at an address.
export function isOpened(one: Source): one is Opened {
    return 'path' in one;
}

// value: whether a word names a source as one is named when it is added.
export function isSource(name: string): boolean {
    try {
        return sourceNamed(name) === name;
    } catch {
        return false;
    }
}

// value: the failure of a source the record holds that nothing of Spwn ever writes there.
const errRecorded = new Error(
    'the record holds a source that would be refused if it were added now: its name, its address, its folder or its path',
);

// invariant: the record is written by the brick that keeps it, and is read as anyone's: each source it answers is
// checked again as it was when it was added, its name, and its address and folder or its path, before it is reached.
export function recorded(one: Source): void {
    if (isOpened(one)) {
        if (!placed(one.path) || !isSource(one.name)) {
            throw errRecorded;
        }
        return;
    }
    let folder: string;
    try {
        sourceNamed(one.name);
        addressed(one.address);
        folder = inside(one.folder);
    } catch {
        throw errRecorded;
    }
    if (folder !== one.folder) {
        throw errRecorded;
    }
}
