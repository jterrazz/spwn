import { leaf } from '../../../../kernel/configuration/place.ts';
import { included } from './landed.ts';

// value: the folder of the home Spwn keeps its own files in, from `$HOME`: the marks of what it placed, and the files
// its blocks load (ADR-024: a block loads a file Spwn wrote under its folder of `~/.config`).
const own = `.config/${leaf}`;

export const marks = `${own}/placed`;

const loaded = `${own}/included`;

// value: the most a file of a plugin holds to be placed: it rides as one word of its step.
export const most = 64 * 1024;

// invariant: a file of a plugin is placed as text: bytes that read as UTF-8, with no NUL, of at most 64 KiB. Anything
// else cannot ride as a word of a step, and is refused before a plan is shown.
export function textOf(bytes: Uint8Array): string | undefined {
    if (bytes.length > most || bytes.includes(0)) {
        return undefined;
    }
    try {
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch {
        return undefined;
    }
}

// value: what a mark says Spwn wrote: a whole file, or a block in a file of the owner's, one whose file had no line
// end at its end when the block was written after it (`block+nl`: the line end Spwn added goes back with the block);
// the entries merged into a JSON file of his (`merge`); or a default of macOS (`default`, its path the domain then the
// key).
export type Kind = 'block' | 'block+nl' | 'default' | 'file' | 'merge';

// value: one mark of Spwn's, read: the plugin and the sum of that plugin's file it was written from, the sha256 of
// what was written (a file's bytes, a block's lines between its markers), what it is, the path from `$HOME`, and the
// lines that follow its first (`more`): for a merge the entries Spwn added, for a default the value it replaced.
export type Mark = {
    readonly plugin: string;
    readonly sum: string;
    readonly holds: string;
    readonly kind: Kind;
    readonly rel: string;
    readonly more?: string;
};

// value: the words a mark's name is the sha256 of: a file by its path, a block by its plugin and its path.
// A default by its domain and key alone, since one key has one value; a merge by its plugin and its path, since two
// plugins may each add their entries to one file.
export function markWords(kind: Kind, plugin: string, rel: string): string {
    switch (kind) {
        case 'file': {
            return `file ${rel}`;
        }
        case 'default': {
            return `default ${rel}`;
        }
        case 'merge': {
            return `merge ${plugin} ${rel}`;
        }
        default: {
            return `block ${plugin} ${rel}`;
        }
    }
}

// value: the very line a step writes in a mark.
export function markLine(mark: Mark): string {
    return `${mark.plugin} ${mark.sum} ${mark.holds} ${mark.kind} ${mark.rel}`;
}

const sha = /^[0-9a-f]{64}$/u;
const kinds: readonly Kind[] = ['file', 'block', 'block+nl', 'merge', 'default'];

// value: a mark read from its line, none for a line that is no mark of Spwn's.
export function markRead(text: string): Mark | undefined {
    const [line = '', ...after] = text.split('\n');
    const [plugin = '', sum = '', holds = '', said = '', ...rest] = line.split(' ');
    const rel = rest.join(' ');
    const kind = kinds.find((one) => one === said);
    const whole = [plugin, sum, rel].every((one) => one !== '') && sha.test(holds);
    const more = after.join('\n');
    return whole && kind !== undefined
        ? { holds, kind, plugin, rel, sum, ...(more === '' ? {} : { more }) }
        : undefined;
}

// invariant: a plugin is named, in a path Spwn builds, by lowercase letters, digits and dashes, with at most one
// `@source/` before them: no other name gets a folder, a marker or a line.
const named = /^(?:@[a-z0-9]+(?:-[a-z0-9]+)*\/)?[a-z0-9]+(?:-[a-z0-9]+)*$/u;

export function pluginNamed(plugin: string): boolean {
    return named.test(plugin);
}

// value: where the file a block loads is kept, from `$HOME`: Spwn's folder, the plugin, the file's path in it.
export function loadedAt(plugin: string, from: string): string {
    return `${loaded}/${plugin}/${from}`;
}

// value: the two markers of a plugin's block, in the managed-block form the setting brick writes.
export function markersOf(plugin: string): readonly [begin: string, end: string] {
    return [`# >>> spwn files ${plugin} >>>`, `# <<< spwn files ${plugin} <<<`];
}

// invariant: a block holds the one thing that loads Spwn's file, as the program that reads the owner's file reads it:
// a shell sources it when it can be read, git includes it, ssh includes it. The path is Spwn's own, built from a
// plugin's name and a plain path, so it holds no word any of the three reads as more than a path.
export function loads(into: string, rel: string): readonly string[] {
    switch (into) {
        case '~/.gitconfig': {
            return ['[include]', `\tpath = ~/${rel}`];
        }
        case '~/.ssh/config': {
            return [`Include ~/${rel}`];
        }
        default: {
            return [`if [ -r "$HOME/${rel}" ]; then . "$HOME/${rel}"; fi`];
        }
    }
}

// invariant: ssh reads an `Include` under a `Host` as that host's alone, so its block opens the file.
export function opens(into: string): boolean {
    return into === '~/.ssh/config';
}

// value: whether a path of the home, written `~/…`, is one of the four a block may be kept in.
export function blockable(into: string): boolean {
    return included.includes(into);
}

// value: what a text holds of a plugin's block: nothing, one whole block and the lines between its markers, or markers
// that do not pair (one alone, two of one, an end before its start).
export type Held =
    | { readonly state: 'none' }
    | { readonly state: 'unpaired' }
    | { readonly state: 'whole'; readonly body: readonly string[] };

export function blockIn(text: string, plugin: string): Held {
    const [begin, end] = markersOf(plugin);
    const lines = text.split('\n');
    const begins = lines.flatMap((line, at) => (line === begin ? [at] : []));
    const ends = lines.flatMap((line, at) => (line === end ? [at] : []));
    const [from] = begins;
    const [to] = ends;
    if (begins.length === 0 && ends.length === 0) {
        return { state: 'none' };
    }
    if (begins.length !== 1 || ends.length !== 1 || from === undefined || to === undefined) {
        return { state: 'unpaired' };
    }
    return from < to ? { body: lines.slice(from + 1, to), state: 'whole' } : { state: 'unpaired' };
}

// value: a whole file to place: the path it lands at from `$HOME`, its mode, its text, the sha256 of its bytes, and the
// path of its mark.
export type Whole = {
    readonly rel: string;
    readonly mode: string;
    readonly text: string;
    readonly holds: string;
    readonly mark: string;
};
