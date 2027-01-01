import type { Folder } from './gateway.ts';
import type { Call } from './model.ts';

export const MAKE = 'library.new';

// value: a Machinefile to make: the name the Library will find it by, and its whole text.
export type NewFile = { readonly name: string; readonly text: string };

// value: the part of the question a refusal is about, with the line of the text when it is one.
export type Blamed = { readonly beside?: 'folder' | 'name' | 'text'; readonly line?: number };

// value: what a file would be before it is written: where, its lines, what it comes to in words, the names nothing
// value: here holds, and the mark the writing is held to; that it is no longer what was shown; or why it cannot be.
export type Previewed =
    | (Blamed & { readonly kind: 'refused'; readonly said: string })
    | {
          readonly kind: 'foretold';
          readonly lines: readonly string[];
          readonly mark: string;
          readonly missing: readonly string[];
          readonly path: string;
          readonly says: readonly { readonly said: string; readonly title: string }[];
      }
    | { readonly kind: 'meanwhile' };

// value: a new file of the Library before it is made. Making it is an act like any other, held to what was shown.
export type Making = { readonly foretell: (file: NewFile) => Promise<Previewed> };

/** The act that makes a file, held to the mark of what was shown; without one it is only what the plan is asked of. */
export const makingOf = ({ name, text }: NewFile, mark = ''): Call => ({
    inputs: { kind: 'machinefile', name, text, ...(mark === '' ? {} : { seen: mark }) },
    name: MAKE,
});

/** The folders a new file can go in: those of this Mac that are read, one's own first. */
export const writableIn = (folders: readonly Folder[]): readonly Folder[] =>
    folders.filter((one) => one.path !== undefined && one.unheard === undefined);

/** How the Library calls a file of a folder: bare in one's own, by its folder in another. */
export const calledIn = (folder: Pick<Folder, 'name' | 'own'>, file: string): string =>
    folder.own ? file : `@${folder.name}/${file}`;
