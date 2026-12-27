// value: the marks of one block of a file: who writes it, which block of theirs it is, and how a line of that file
// opens a comment. Two writers of one name never share a block: the space is in each marker.
export type Mark = {
    readonly comment: string;
    readonly name: string;
    readonly space: string;
};

function start(m: Mark): string {
    return `${m.comment} >>> spwn ${m.space} ${m.name} >>>`;
}

function end(m: Mark): string {
    return `${m.comment} <<< spwn ${m.space} ${m.name} <<<`;
}

// value: whether a line of a file reads as a marker of some block of Spwn's, whoever writes that block.
export function marks(comment: string, line: string): boolean {
    return (
        line.startsWith(`${comment} `) &&
        /^(?:>>>|<<<) spwn .+ (?:>>>|<<<)\r?$/u.test(line.slice(comment.length + 1))
    );
}

// value: a block as a file holds it: whether it is there, the lines between its markers, and the bytes it spans, its
// two markers and their line ends included.
export type Found = {
    readonly body: string;
    readonly from: number;
    readonly there: boolean;
    readonly to: number;
};

// value: what became of a block a setting asked for, in the words a person reads.
export type Outcome =
    | 'already as Spwn writes it'
    | 'left as the owner has it'
    | 'left out as the owner took it out'
    | 'not there'
    | 'taken back'
    | 'written';

export const written: Outcome = 'written';
export const already: Outcome = 'already as Spwn writes it';
export const owners: Outcome = 'left as the owner has it';
export const deleted: Outcome = 'left out as the owner took it out';
export const taken: Outcome = 'taken back';
export const absent: Outcome = 'not there';

// value: a file whose markers do not pair: what is wrong, by its lines, counted from 1.
export class DamagedError extends Error {
    readonly mark: Mark;
    readonly lines: string;

    constructor(mark: Mark, lines: string) {
        super(`the block ${mark.space} ${mark.name} is damaged: ${lines}`);
        this.name = 'DamagedError';
        this.mark = mark;
        this.lines = lines;
    }
}

// value: the text cut after each line end, as Go's `strings.SplitAfter` cuts it: a last empty piece when it ends one.
function splitAfter(text: string): readonly string[] {
    const pieces = text.split('\n');
    return pieces.map((piece, at) => (at < pieces.length - 1 ? `${piece}\n` : piece));
}

// invariant: a block is its start marker, then its end marker, each a whole line of its own, ended by
// LF or CRLF; any other pairing is
// damage, said by its lines: a start met again before its end, an end with no start, a start that never ends, and a
// second whole block of the same marks.
export function find(text: string, m: Mark): Found {
    let found: Found = { body: '', from: 0, there: false, to: 0 };
    let open = 0;
    let opened = 0;
    let offset = 0;
    let from = 0;
    for (const [at, line] of splitAfter(text).entries()) {
        const number = at + 1;
        const bare = line.replace(/\r?\n$/u, '');
        if (bare === start(m)) {
            if (opened > 0) {
                throw new DamagedError(
                    m,
                    `its start at line ${String(opened)} is met again at line ${String(number)}, before its end`,
                );
            }
            if (found.there) {
                throw new DamagedError(m, `a second block starts at line ${String(number)}`);
            }
            opened = number;
            open = offset + line.length;
            from = offset;
        } else if (bare === end(m)) {
            if (opened === 0) {
                throw new DamagedError(
                    m,
                    `its end at line ${String(number)} has no start: the line \`${start(m)}\` is missing before it`,
                );
            }
            found = { body: text.slice(open, offset), from, there: true, to: offset + line.length };
            opened = 0;
        }
        offset += line.length;
    }
    if (opened > 0) {
        throw new DamagedError(
            m,
            `its start at line ${String(opened)} never ends: the line \`${end(m)}\` is missing after it`,
        );
    }
    return found;
}

function ended(body: string): string {
    return body !== '' && !body.endsWith('\n') ? `${body}\n` : body;
}

// invariant: an editor that writes every line end as CRLF edited no word: the block stays the one Spwn wrote.
function same(body: string, given: string): boolean {
    return body.replaceAll('\r\n', '\n') === ended(given).replaceAll('\r\n', '\n');
}

function marked(m: Mark, body: string): string {
    return `${start(m)}\n${body}${end(m)}\n`;
}

// invariant: a block is the only part of a file Spwn writes, and every byte outside its markers stays as it was. A
// body ends its last line. A block that is there is replaced only when it holds what Spwn last wrote, `wrote`, given
// when Spwn wrote one: a block Spwn has no record of, or one the owner edited since, is his, and left. A block Spwn
// wrote that is no longer there was taken out by the owner, and stays out. A block that is not there and never was
// lands at the end of the file, after a line end given to a last line that had none, and its end marker always ends
// its own line, so nothing appended later is ever glued to it.
export function put(
    text: string,
    m: Mark,
    given: string,
    wrote: string | undefined,
): readonly [string, Outcome] {
    const body = ended(given);
    const found = find(text, m);
    if (found.there) {
        if (same(found.body, body)) {
            return [text, already];
        }
        if (wrote === undefined || !same(found.body, wrote)) {
            return [text, owners];
        }
        return [text.slice(0, found.from) + marked(m, body) + text.slice(found.to), written];
    }
    if (wrote !== undefined) {
        return [text, deleted];
    }
    const before = text !== '' && !text.endsWith('\n') ? `${text}\n` : text;
    return [before + marked(m, body), written];
}

// invariant: a block led lands first in the file, before every line of the owner's, so what it holds is read before
// them, and only where the file holds no block of its marks: a block there, as Spwn writes it or as the owner edited
// it, is left. Taken back by take, the file is the owner's bytes again, whole.
export function lead(text: string, m: Mark, given: string): readonly [string, Outcome] {
    const body = ended(given);
    const found = find(text, m);
    if (found.there) {
        return [text, same(found.body, body) ? already : owners];
    }
    return [marked(m, body) + text, written];
}

// invariant: a block is taken back only when it holds what Spwn wrote, and then its bytes alone go; a block the owner
// edited is left and said, and so is one he deleted.
export function take(text: string, m: Mark, wrote: string): readonly [string, Outcome] {
    const found = find(text, m);
    if (!found.there) {
        return [text, absent];
    }
    if (!same(found.body, wrote)) {
        return [text, owners];
    }
    return [text.slice(0, found.from) + text.slice(found.to), taken];
}
