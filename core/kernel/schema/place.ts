// value: where the next token after an offset begins, blanks and comments passed: the oracle places a document that
// holds nothing where the token after it begins.
export function following(source: string, offset: number): number {
    let at = offset;
    while (at < source.length) {
        const character = source[at] ?? '';
        if (character === '#') {
            const end = source.indexOf('\n', at);
            at = end === -1 ? source.length : end;
        } else if (' \t\r\n'.includes(character)) {
            at++;
        } else {
            break;
        }
    }
    return at;
}

export class Place {
    readonly source: string;
    readonly lines: Int32Array;
    readonly starts: Int32Array;

    // invariant: a line ends at a line feed, a carriage return, or both, as the oracle counts lines, and a column
    // counts characters, never UTF-16 units; both are taken in one pass, so a place costs nothing more.
    constructor(source: string) {
        this.source = source;
        this.lines = new Int32Array(source.length + 1);
        this.starts = new Int32Array(source.length + 1);
        let line = 1;
        let column = 1;
        for (let i = 0; i <= source.length; i++) {
            this.lines[i] = line;
            this.starts[i] = column;
            const unit = source.codePointAt(i) ?? 0;
            const broken = unit === 0x0a || (unit === 0x0d && source[i + 1] !== '\n');
            column += unit > 0xff_ff ? 0 : 1;
            if (broken) {
                line++;
                column = 1;
            }
        }
    }

    // value: the line and the column of an offset, the column counted in characters as the oracle counts them.
    at(offset: number): readonly [number, number] {
        const at = Math.min(Math.max(offset, 0), this.source.length);
        return [this.lines[at] ?? 1, this.starts[at] ?? 1];
    }

    // invariant: the token after an offset, and the end of a text that does not end its last line is placed on the
    // line after, as go-yaml's scanner closes the stream on a new line.
    next(offset: number): readonly [number, number] {
        const at = following(this.source, offset);
        const [line, column] = this.at(at);
        return at === this.source.length && column > 1 ? [line + 1, 1] : [line, column];
    }

    // value: where a value that writes nothing is placed by the oracle: right after the indicator before it, the
    // blanks and a comment after that indicator passed over.
    after(offset: number): number {
        let at = offset;
        while (at > 0 && ' \t'.includes(this.source[at - 1] ?? '')) {
            at--;
        }
        return ':-?'.includes(this.source[at - 1] ?? '') && at > 0 ? at : offset;
    }

    // value: where a node with properties begins, at its first anchor or tag, as the oracle places it.
    start(offset: number, props: boolean): number {
        if (!props) {
            return offset;
        }
        let begins = offset;
        for (let round = 0; round < 2; round++) {
            const token = this.propertyBefore(begins);
            if (!token.startsWith('&') && !token.startsWith('!')) {
                break;
            }
            begins = this.endBefore(begins) + 1 - token.length;
        }
        return begins;
    }

    private endBefore(offset: number): number {
        let end = offset - 1;
        while (end >= 0 && ' \t\r\n'.includes(this.source[end] ?? '')) {
            end--;
        }
        return end;
    }

    private propertyBefore(offset: number): string {
        const end = this.endBefore(offset);
        let first = end;
        while (first >= 0 && !' \t\r\n,[{'.includes(this.source[first] ?? ' ')) {
            first--;
        }
        const written = this.source.slice(first + 1, end + 1);
        const marked = Math.max(written.lastIndexOf(':!'), written.lastIndexOf(':&'));
        return marked < 0 ? written : written.slice(marked + 1);
    }
}
