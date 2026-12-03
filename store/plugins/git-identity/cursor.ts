// value: the characters an atom of an address may hold: every visible character, ASCII or not, but the specials of RFC
// 5322, and the dot only where the atom is a dot-atom of a phrase.
function atext(character: string, dot: boolean): boolean {
    if (character === '.') {
        return dot;
    }
    const code = character.codePointAt(0) ?? 0;
    return (
        !String.raw`()<>[]:;@\,"`.includes(character) &&
        ((code > 0x20 && code < 0x7f) || code >= 0x80)
    );
}

// value: where a reader of an address stands in its text, and the pieces of the grammar it takes from there: the
// folding white space and comments between words, a quoted string, an atom, and the address between the brackets.
export class Cursor {
    readonly #text: string;
    #at = 0;

    constructor(text: string) {
        this.#text = text;
    }

    done(): boolean {
        return this.#at >= this.#text.length;
    }

    peek(): string {
        return this.#text.charAt(this.#at);
    }

    take(character: string): boolean {
        if (this.peek() !== character || this.done()) {
            return false;
        }
        this.#at += 1;
        return true;
    }

    space(): void {
        while (!this.done() && ' \t\r\n'.includes(this.peek())) {
            this.#at += 1;
        }
    }

    // invariant: the white space and the comments, which nest and quote their parentheses with a backslash, are skipped;
    // a comment never closed is not.
    blank(): boolean {
        this.space();
        while (this.peek() === '(' && !this.done()) {
            if (!this.comment()) {
                return false;
            }
            this.space();
        }
        return true;
    }

    // invariant: a quoted string runs to its closing quote, a backslash giving the character after it as it is; one
    // never closed is undefined.
    quoted(): string | undefined {
        if (!this.take('"')) {
            return undefined;
        }
        let held = '';
        while (!this.done()) {
            const character = this.peek();
            this.#at += 1;
            if (character === '"') {
                return held;
            }
            if (character === '\\') {
                if (this.done()) {
                    return undefined;
                }
                held += this.peek();
                this.#at += 1;
            } else {
                held += character;
            }
        }
        return undefined;
    }

    atom(dot: boolean): string | undefined {
        const from = this.#at;
        while (
            !this.done() &&
            atext(String.fromCodePoint(this.#text.codePointAt(this.#at) ?? 0), dot)
        ) {
            this.#at += String.fromCodePoint(this.#text.codePointAt(this.#at) ?? 0).length;
        }
        return this.#at === from ? undefined : this.#text.slice(from, this.#at);
    }

    // invariant: an address is a local part, the quoted string or the dot-atom that does not begin, end or hold two
    // dots, an `@`, and a domain: a dot-atom or a literal in brackets.
    spec(): string | undefined {
        this.blank();
        const local = this.peek() === '"' ? this.quoted() : this.dotAtom();
        if (local === undefined || local === '' || !this.take('@')) {
            return undefined;
        }
        const domain = this.domain();
        return domain === undefined ? undefined : `${local}@${domain}`;
    }

    domain(): string | undefined {
        this.blank();
        if (this.peek() !== '[') {
            return this.dotAtom();
        }
        const from = this.#at;
        this.#at += 1;
        while (!this.done() && this.peek() !== ']') {
            if (this.peek() === '[' || this.peek() === '\\') {
                this.#at = from;
                return undefined;
            }
            this.#at += 1;
        }
        if (!this.take(']')) {
            this.#at = from;
            return undefined;
        }
        return this.#text.slice(from, this.#at);
    }

    private dotAtom(): string | undefined {
        const atom = this.atom(true);
        const sound =
            atom !== undefined &&
            !atom.startsWith('.') &&
            !atom.endsWith('.') &&
            !atom.includes('..');
        return sound ? atom : undefined;
    }

    private comment(): boolean {
        let depth = 0;
        while (!this.done()) {
            const character = this.peek();
            this.#at += 1;
            if (character === '\\') {
                this.#at += 1;
            } else if (character === '(') {
                depth += 1;
            } else if (character === ')') {
                depth -= 1;
                if (depth === 0) {
                    return true;
                }
            }
        }
        return false;
    }
}
