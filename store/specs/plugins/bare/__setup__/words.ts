// value: what the reading of a script keeps: its words with their quotes taken off, and the operators between them.
export type Token = {
    readonly kind: 'operator' | 'word';
    readonly text: string;
    readonly plain: boolean;
};

type Read = { readonly tokens: readonly Token[]; readonly inside: readonly string[] };

const operator = /^(?:&&|\|\||;;|<<-?|>>|[<>]&|[;&|()<>\n])/u;

// value: where a bracket opened just before `from` closes, its own quotes and brackets passed over.
function closing(text: string, from: number): number {
    let depth = 1;
    let quote = '';
    for (let at = from; at < text.length; at++) {
        const one = text[at] ?? '';
        if (one === '\\' && quote !== "'") {
            at++;
        } else if (quote !== '') {
            quote = one === quote ? '' : quote;
        } else if (one === '"' || one === "'") {
            quote = one;
        } else if (one === '(') {
            depth++;
        } else if (one === ')' && --depth === 0) {
            return at;
        }
    }
    return text.length;
}

type Piece = {
    readonly end: number;
    readonly inside?: string;
    readonly quote?: string;
    readonly text: string;
};

// value: what a shell reads as one piece after a sign of its own: a command, a value, a character kept as it is.
function signed(text: string, at: number): Piece | undefined {
    if (text.startsWith('$(', at)) {
        const end = closing(text, at + 2);
        const inside = text.startsWith('$((', at) ? '' : text.slice(at + 2, end);
        return { end: end + 1, inside, text: '$()' };
    }
    if (text.startsWith('${', at)) {
        const end = text.indexOf('}', at) + 1;
        return { end, text: text.slice(at, end) };
    }
    if (text[at] === '\\') {
        const after = text[at + 1] ?? '';
        return { end: at + 2, text: after === '\n' ? '' : after };
    }
    return undefined;
}

// value: the next piece of a word, under the quote it is written in, or none where the word ends.
function pieceAt(text: string, at: number, quote: string): Piece | undefined {
    const one = text[at] ?? '';
    const own = quote === "'" ? undefined : signed(text, at);
    if (own !== undefined) {
        return own;
    }
    if (quote !== '') {
        return one === quote ? { end: at + 1, quote: '', text: '' } : { end: at + 1, text: one };
    }
    if (one === '"' || one === "'") {
        return { end: at + 1, quote: one, text: '' };
    }
    const ends = one === '' || /\s/u.test(one) || operator.test(text.slice(at));
    return ends ? undefined : { end: at + 1, text: one };
}

// value: one word from where it starts, its quotes off, with the commands written inside it.
function wordAt(text: string, start: number) {
    const inside: string[] = [];
    let [at, quote, word, plain] = [start, '', '', true];
    while (at < text.length) {
        const piece = pieceAt(text, at, quote);
        if (piece === undefined) {
            break;
        }
        plain &&= piece.quote === undefined;
        quote = piece.quote ?? quote;
        word += piece.text;
        inside.push(...(piece.inside === undefined ? [] : [piece.inside]));
        at = piece.end;
    }
    return { at, inside, token: { kind: 'word', plain, text: word } as const };
}

// value: where the text goes on once a space, a line that goes on or a comment is passed over, or none for a word.
function passed(text: string, at: number): number | undefined {
    if (/\s/u.test(text[at] ?? '')) {
        return at + 1;
    }
    if (text.startsWith('\\\n', at)) {
        return at + 2;
    }
    if (text[at] === '#') {
        const end = text.indexOf('\n', at);
        return end === -1 ? text.length : end;
    }
    return undefined;
}

// value: the texts handed on input that start on this line, by the word that ends each: one that starts as a shell
// script is kept to be read, any other is data.
function bodiesAt(text: string, start: number, ends: readonly string[]) {
    const inside: string[] = [];
    let at = start;
    for (const end of ends) {
        const stop = new RegExp(`^\\t*${end}$`, 'mu').exec(text.slice(at));
        const body = text.slice(at, at + (stop?.index ?? text.length));
        inside.push(/^#!\S*(?:\/| )(?:ba|da)?sh\b/u.test(body) ? body : '');
        at += body.length + (stop?.[0].length ?? 0);
    }
    return { at, inside };
}

// value: the words of a script, and what is written inside them to be read as a script of its own.
export function read(text: string): Read {
    const tokens: Token[] = [];
    const inside: string[] = [];
    const ends: string[] = [];
    let at = 0;
    while (at < text.length) {
        const [first = ''] = operator.exec(text.slice(at)) ?? [];
        const after = first === '' ? passed(text, at) : undefined;
        if (first.startsWith('<<')) {
            const [space = ''] = /^\s*/u.exec(text.slice(at + first.length)) ?? [];
            const word = wordAt(text, at + first.length + space.length);
            ends.push(word.token.text);
            ({ at } = word);
        } else if (first !== '') {
            tokens.push({ kind: 'operator', plain: true, text: first });
            const bodies = bodiesAt(text, at + first.length, first === '\n' ? ends.splice(0) : []);
            inside.push(...bodies.inside);
            ({ at } = bodies);
        } else if (after === undefined) {
            const word = wordAt(text, at);
            tokens.push(word.token);
            inside.push(...word.inside);
            ({ at } = word);
        } else {
            at = after;
        }
    }
    return { inside, tokens };
}
