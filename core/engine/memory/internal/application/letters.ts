const valid = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

const replacement = String.fromCodePoint(0xff_fd);

// value: each byte that begins a letter of more than one byte, by its range: how many bytes the letter takes, and
// the range its second byte must fall in, as Go's `utf8.DecodeRune` reads it: no surrogate, nothing past U+10FFFF, no
// form longer than it needs. Every byte after the second falls in 0x80 to 0xBF.
type Lead = {
    readonly from: number;
    readonly high: number;
    readonly low: number;
    readonly taken: number;
    readonly to: number;
};

const leads: readonly Lead[] = [
    { from: 0x80, high: 0xdf, low: 0xc2, taken: 2, to: 0xbf },
    { from: 0xa0, high: 0xe0, low: 0xe0, taken: 3, to: 0xbf },
    { from: 0x80, high: 0xec, low: 0xe1, taken: 3, to: 0xbf },
    { from: 0x80, high: 0xed, low: 0xed, taken: 3, to: 0x9f },
    { from: 0x80, high: 0xef, low: 0xee, taken: 3, to: 0xbf },
    { from: 0x90, high: 0xf0, low: 0xf0, taken: 4, to: 0xbf },
    { from: 0x80, high: 0xf3, low: 0xf1, taken: 4, to: 0xbf },
    { from: 0x80, high: 0xf4, low: 0xf4, taken: 4, to: 0x8f },
];

function within(byte: number | undefined, low: number, high: number): boolean {
    return byte !== undefined && byte >= low && byte <= high;
}

// value: how many bytes the letter of UTF-8 at a place takes, or none when the bytes there begin no letter.
function width(bytes: Uint8Array, at: number): number {
    const first = bytes[at] ?? 0;
    if (first < 0x80) {
        return 1;
    }
    const lead = leads.find((one) => first >= one.low && first <= one.high);
    if (lead === undefined) {
        return 0;
    }
    const { from, taken, to } = lead;
    const rest = Array.from({ length: taken - 2 }, (_, i) => bytes[at + 2 + i]);
    return within(bytes[at + 1], from, to) && rest.every((one) => within(one, 0x80, 0xbf))
        ? taken
        : 0;
}

// invariant: a document is printed as the oracle prints it, Go's bytes held as a text and written as JSON: each
// letter of UTF-8 as it is, and each byte that begins none as U+FFFD alone, where a decoder of the web would replace a
// whole broken sequence once.
export function text(bytes: Uint8Array): string {
    try {
        return valid.decode(bytes);
    } catch {
        let said = '';
        for (let at = 0; at < bytes.length;) {
            const taken = width(bytes, at);
            said += taken === 0 ? replacement : valid.decode(bytes.subarray(at, at + taken));
            at += Math.max(taken, 1);
        }
        return said;
    }
}
