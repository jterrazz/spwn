// value: what a person is shown while a provider's program waits for them.
type Shown = { readonly address: string; readonly code?: string };

// value: what the entry of a provider lets its sign-in show, as `asks` declares it.
export type Asks = {
    readonly besides?: readonly string[] | undefined;
    readonly code?: undefined | { readonly after: string; readonly shape: string };
    readonly pages: readonly string[];
};

// value: the program named a page its entry does not allow.
export const elsewhere = 'elsewhere';

// value: how much of what a program said is held to find a code or an address cut in two; what is before it is let go.
const held = 4096;

// value: what a program writes to colour its words, and an address in what it wrote.
const colours = new RegExp(`${String.fromCodePoint(27)}\\[[\\d;?]*[A-Za-z]`, 'gu');
const addresses = /[a-z][\d+.a-z-]*:\/\/[^\s"'<>()]+/giu;

// invariant: an address is of a page when it is on its very host, over https, with no name in it, and is that page or
// below it: one that only begins with the same letters is another.
function below(address: URL, page: string): boolean {
    const { origin, pathname } = new URL(page);
    return (
        address.protocol === 'https:' &&
        address.origin === origin &&
        address.username === '' &&
        address.password === '' &&
        (address.pathname === pathname ||
            address.pathname.startsWith(pathname.endsWith('/') ? pathname : `${pathname}/`))
    );
}

const literal = (text: string): string => text.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`);

// value: what a sign-in asks of a person, found in what its program says as it says it, in pieces cut anywhere.
// invariant: a word is read once what follows it has come, so half a code or half an address is never shown; what is
// neither is let go, and no other word of the program leaves here.
export class Asking {
    readonly #asks: Asks;
    #code = '';
    #paged = false;
    #said = '';

    constructor(asks: Asks) {
        this.#asks = asks;
    }

    // value: whether its program named its page, and no code its entry describes was read yet.
    get lacksCode(): boolean {
        return this.#paged && this.#asks.code !== undefined && this.#code === '';
    }

    // value: what to show from now on, `elsewhere` for a page that is not allowed, none when nothing new was said.
    told(piece: string): Shown | typeof elsewhere | undefined {
        this.#said = `${this.#said}${piece}`.replaceAll(colours, '');
        const whole = /^[\s\S]*\s/u.exec(this.#said)?.[0] ?? '';
        const found = this.#found(whole);
        this.#said = this.#said.slice(-held);
        return found;
    }

    #found(whole: string): ReturnType<Asking['told']> {
        const page = this.#paged ? undefined : this.#pageIn(whole);
        if (page === elsewhere) {
            return elsewhere;
        }
        this.#paged ||= page !== undefined;
        const { code, pages } = this.#asks;
        if (code === undefined) {
            return page === undefined ? undefined : { address: page };
        }
        const found = this.#code === '' ? codeIn(whole, code) : undefined;
        const [first] = pages;
        if (found === undefined || first === undefined) {
            return undefined;
        }
        this.#code = found;
        return { address: first, code: found };
    }

    #pageIn(whole: string): string | undefined {
        for (const [word] of whole.matchAll(addresses)) {
            const address = URL.parse(word.replace(/[!,.:;]+$/u, ''));
            if (address !== null && this.#asks.pages.some((page) => below(address, page))) {
                return address.href;
            }
            if (
                address === null ||
                !(this.#asks.besides ?? []).some((page) => below(address, page))
            ) {
                return elsewhere;
            }
        }
        return undefined;
    }
}

// value: the first word of that shape said right after the words that announce it, whatever their capitals, with a
// colon, a parenthesis or nothing between the two.
function codeIn(
    whole: string,
    { after, shape }: { readonly after: string; readonly shape: string },
): string | undefined {
    const code = new RegExp(
        `^[\\s:(]*(?<code>${literal(shape).replaceAll('X', String.raw`[\dA-Z]`)})[\\s)]`,
        'u',
    );
    const announced = new RegExp(literal(after), 'giu');
    return Array.from(whole.matchAll(announced), (one) =>
        code.exec(whole.slice(one.index + one[0].length)),
    ).find((found) => found !== null)?.groups?.code;
}
