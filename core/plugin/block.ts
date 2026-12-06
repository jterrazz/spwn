import { quoted } from './quote.ts';

// value: the folders of the home Spwn keeps its own files in, where no setting writes: `.spwn`, and in the roots of its
// settings, state and data the folder of every channel's leaf, `spwn` or `spwn-` then its words, whichever channel a
// machine's program was built as.
const own = /^(?:\.spwn|(?:\.config|\.local\/state|\.local\/share)\/spwn(?:-[a-z0-9]+)*)(?:\/|$)/u;

// value: a path made as short as its names say, as Go's `path.Clean` makes it: no empty name, no `.`, a `..` taking
// back the name before it, and `.` for nothing at all.
function clean(path: string): string {
    const rooted = path.startsWith('/');
    const kept: string[] = [];
    for (const name of path.split('/')) {
        const back = name === '..' && kept.length > 0 && kept.at(-1) !== '..';
        if (back) {
            kept.pop();
        } else if (name !== '' && name !== '.' && (name !== '..' || !rooted)) {
            kept.push(name);
        }
    }
    const joined = kept.join('/');
    if (rooted) {
        return `/${joined}`;
    }
    return joined === '' ? '.' : joined;
}

// invariant: a file is named by a clean path from the home that never climbs nor starts at the root, outside the
// folders Spwn keeps its own files in.
function placed(file: string): Error | undefined {
    const climbs = file === '..' || file.startsWith('../');
    if (file === '' || file.startsWith('/') || clean(file) !== file || climbs) {
        return new Error(`its file ${quoted(file)} is no clean path from the home`);
    }
    if (own.test(file)) {
        return new Error(`its file ${file} is in a folder Spwn keeps its own files in`);
    }
    return undefined;
}

// invariant: a mode is the user's to read and write, and nobody else's: its owner may read and write, its group and
// the others nothing, and it holds no bit past the nine of a permission.
function closed(mode: number): boolean {
    const owner = Math.floor(mode / 0o100) % 0o10;
    return mode <= 0o777 && mode % 0o100 === 0 && owner >= 0o6;
}

// value: one marked block a value keeps in a file of the home of the user its machine runs as: the file, a clean path
// from the home; the mode a file the core makes takes; how a line of that file opens a comment; and its lines. The
// core writes the lines between two markers of its own and nothing outside them.
export class Block {
    readonly file: string;
    readonly mode: number;
    readonly comment: string;
    readonly lines: readonly string[];

    constructor(
        given: {
            readonly comment?: string;
            readonly file?: string;
            readonly lines?: readonly string[];
            readonly mode?: number;
        } = {},
    ) {
        this.file = given.file ?? '';
        this.mode = given.mode ?? 0;
        this.comment = given.comment ?? '';
        this.lines = [...(given.lines ?? [])];
    }

    // invariant: a block lands in a file of the home, by a clean path that never climbs nor starts at the root, outside
    // the folders Spwn keeps its own files in; a file the core makes is closed to every other user, and the block holds
    // at least a line, none of which is a line end.
    sound(): Error | undefined {
        const { file } = this;
        const unplaced = placed(file);
        if (unplaced !== undefined) {
            return unplaced;
        }
        if (!closed(this.mode)) {
            return new Error(
                `its file ${file} takes the mode ${this.mode.toString(8)}, and a file a setting makes is its user's to read and write alone`,
            );
        }
        if (this.comment === '') {
            return new Error(`its file ${file} has no comment to mark a block with`);
        }
        if (this.lines.length === 0) {
            return new Error(`its block in ${file} holds no line`);
        }
        if (this.lines.some((line) => line.includes('\n') || line.includes('\r'))) {
            return new Error(`a line of its block in ${file} holds a line end`);
        }
        return undefined;
    }
}
