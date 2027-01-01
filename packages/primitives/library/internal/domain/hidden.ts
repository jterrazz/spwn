// value: a character a person would not see in a text shown to them: a control, a mark of form or of direction, a line end
// other than that of a Mac, or one the letters ignore.
const unseen = /[^\P{Cc}\t\n]|[\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
const unshown = /[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/gu;

// value: a whole emoji, whose pieces are joined by marks that mean nothing anywhere else.
const emoji =
    /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*|[#*\d]\uFE0F\u20E3/gu;

function codeOf(character: string): string {
    const point = character.codePointAt(0) ?? 0;
    return `U+${point.toString(16).toUpperCase().padStart(4, '0')}`;
}

// value: what a text hides from who reads it, in words, with the line of it; none when it hides nothing.
export function hiddenIn(text: string): string | undefined {
    const plainly = text.replaceAll(emoji, (whole) => '.'.repeat(whole.length));
    const found = unseen.exec(plainly);
    if (found === null) {
        return undefined;
    }
    const line = `line ${String(plainly.slice(0, found.index).split('\n').length)}`;
    return plainly.startsWith('\r\n', found.index)
        ? `${line}: its lines end as on Windows: save it with the line ends of a Mac (LF)`
        : `${line}: it holds a character nobody sees, ${codeOf(found[0])}`;
}

// value: a sentence that carries words of another file, each character nobody would see in it named by its code.
export function shown(says: string): string {
    const kept = new Map<string, string>();
    const held = says.replaceAll(emoji, (whole) => {
        const key = String.fromCodePoint(0xf_00_00 + kept.size);
        kept.set(key, whole);
        return key;
    });
    return held
        .replaceAll(unshown, codeOf)
        .replaceAll(/[\u{F0000}-\u{FFFFD}]/gu, (key) => kept.get(key) ?? codeOf(key));
}
