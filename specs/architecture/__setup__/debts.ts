import type { Files } from '../../__setup__/files.ts';
import { owedFile } from './channels.ts';
import { lines } from './port.ts';
import { patchedFile } from './rules/patched.ts';

// value: the story files of the command line parked for a later space, each a line of `specs/stories/parked.txt`,
// `<file> parked for the <Agent|OS> space`: the stories runner reports them parked, never passing or failing, and
// `specs/stories/listed/parked.test.ts` holds each to the program having no such command yet.
export const parkedStories = 'specs/stories/parked.txt';
const parkedStory = /^\S+\.spec\.yaml parked for the (?:Agent|OS) space$/u;

// value: the story files the list parks, each the first word of its line.
export function storiesParked(files: Files): ReadonlySet<string> {
    return new Set(lines(files.read(parkedStories) ?? '').map((line) => line.split(' ')[0] ?? ''));
}

// value: the kinds that may rise, by lines that carry their form alone, and stand outside the debt sum: the story files
// parked for a later space, and the patched dependencies, the lines of `specs/architecture/patched.txt`, each a
// name, an exact version, the sha256 of its patch, a record and an amendment, which rule I-10 reads whole and refuses when
// a line lacks one.
export const mayRise: ReadonlySet<string> = new Set([parkedStories, patchedFile]);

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

// value: the parked story files, a count while their list is in the tree.
export function storyCeilings(files: Files): readonly {
    readonly count: number;
    readonly direction: 'ceiling';
    readonly name: string;
}[] {
    const listed = files.read(parkedStories);
    return listed === undefined
        ? []
        : [{ count: lines(listed).length, direction: 'ceiling', name: parkedStories }];
}

// invariant: no line of the kinds that may rise lacks its form.
export function unformed(files: Files): readonly string[] {
    return lines(files.read(parkedStories) ?? '')
        .filter((line) => !parkedStory.test(line))
        .map((line) => `${parkedStories}: \`${line}\` names no space it is parked for`);
}
