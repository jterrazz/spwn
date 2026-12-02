import type { Files } from '../fs/files.ts';
import type { Actor } from '../fs/inodes.ts';
import { refuse } from '../fs/refusal.ts';
import type { Branching } from './branches.ts';
import type { Numbers } from './numbers.ts';
import type { Descriptors } from './opened.ts';

// value: what the emulated door's verbs need: the machine's files, the process's descriptors, who it is, and the
// numbers of its system.
export interface Doorway {
    readonly actor: Actor;
    readonly branching: Branching;
    readonly descriptors: Descriptors;
    readonly files: Files;
    readonly numbers: Numbers;
}

// value: the branch a verb answers through when it gives a value, named by the verb at the place it decides it.
export function took(way: Doorway, tag: string): void {
    way.branching.tag = tag;
}

// value: the folder a descriptor holds, searched with leave to enter it.
export function searched(way: Doorway, dir: number): number {
    const folder = way.descriptors.folder(dir);
    return way.files.may(folder, way.actor, 1) ? folder : refuse('EACCES');
}

// invariant: a name is made where none is, in a folder its maker may write.
export function absent(way: Doorway, folder: number, name: string): void {
    if (way.files.entry(folder, name) !== undefined) {
        refuse('EEXIST');
    }
    way.files.addable(folder, way.actor);
}
