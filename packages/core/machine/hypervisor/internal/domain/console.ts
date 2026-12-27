const escape = String.fromCodePoint(0x1b);

function within(code: number | undefined, low: number, high: number): boolean {
    return code !== undefined && code >= low && code <= high;
}

// value: where the escape of a terminal that starts at `at` ends: `ESC [`, then its numbers, `;` and `?`, then its
// intermediate bytes, then one final byte; `at` itself when no such escape starts there.
function escaped(line: string, at: number): number {
    if (line[at] !== escape || line[at + 1] !== '[') {
        return at;
    }
    let end = at + 2;
    while (/[0-9;?]/u.test(line[end] ?? '')) {
        end += 1;
    }
    while (within(line.codePointAt(end), 0x20, 0x2f)) {
        end += 1;
    }
    return within(line.codePointAt(end), 0x40, 0x7e) ? end + 1 : at;
}

// value: a line without the colors and cursor moves a guest's terminal writes.
function plain(line: string): string {
    let kept = '';
    let at = 0;
    while (at < line.length) {
        const end = escaped(line, at);
        if (end === at) {
            kept += line[at] ?? '';
            at += 1;
        } else {
            at = end;
        }
    }
    return kept;
}

// value: the lines of a text as Go's `strings.Lines` cuts them, each with its end of line.
function lines(written: string): readonly string[] {
    return written.split(/(?<=\n)/u).filter((line) => line !== '');
}

// invariant: a console is read as words: each line loses the escapes of a terminal and its carriage return, a line left
// blank says nothing and is dropped, and of what is left the last most lines are kept, zero keeping all.
export function meaningful(written: string, most: number): readonly string[] {
    const kept: string[] = [];
    for (const line of lines(written)) {
        const words = plain(line.replace(/[\r\n]+$/u, '')).replace(/\r+$/u, '');
        if (words.trim() !== '') {
            kept.push(words);
        }
    }
    return most > 0 && kept.length > most ? kept.slice(-most) : kept;
}
