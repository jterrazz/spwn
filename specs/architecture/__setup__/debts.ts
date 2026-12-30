import type { Files } from '../../__setup__/files.ts';
import { owedFile } from './channels.ts';
import { lines } from './port.ts';
import { patchedFile } from './rules/patched.ts';

// value: the kind that may rise, by lines that carry their form alone, and stands outside the debt sum: the patched
// dependencies, the lines of `specs/architecture/patched.txt`, each a name, an exact version, the sha256 of its patch, a
// record and an amendment, which rule I-10 reads whole and refuses when a line lacks one.
export const mayRise: ReadonlySet<string> = new Set([patchedFile]);

// value: the files that still name a channel outside its table, each a line of `specs/architecture/channels/owed.txt`
// with the lot that draws its names from the table: a count of its own that only falls and stands outside the debt sum,
// since the list is new with its suite and replaces no list of the base.
export const channelsList = owedFile;

export function channelsCeilings(files: Files): readonly {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
}[] {
    const listed = files.read(owedFile);
    return listed === undefined
        ? []
        : [{ count: lines(listed).length, direction: 'ceiling', name: owedFile }];
}

// value: the patched dependencies, a count while the file is in the tree; the file is the rule's, and may be absent.
export function patchedCeilings(files: Files): readonly {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
}[] {
    const patched = files.read(patchedFile);
    return patched === undefined
        ? []
        : [{ count: lines(patched).length, direction: 'ceiling', name: patchedFile }];
}
