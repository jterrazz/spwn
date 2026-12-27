// value: a letter of a version as dpkg orders it: `~` before the end of the text, letters before every other mark.
function weight(letter: string): number {
    if (letter === '~') {
        return -1;
    }
    if (letter === '') {
        return 0;
    }
    const code = letter.codePointAt(0) ?? 0;
    return /[A-Za-z]/u.test(letter) ? code : code + 256;
}

function byLetters(one: string, other: string): number {
    for (let at = 0; at < Math.max(one.length, other.length); at += 1) {
        const apart = weight(one.charAt(at)) - weight(other.charAt(at));
        if (apart !== 0) {
            return apart;
        }
    }
    return 0;
}

function byDigits(one: string, other: string): number {
    const [first, second] = [one, other].map((digits) => digits.replace(/^0+/u, ''));
    return (
        (first?.length ?? 0) - (second?.length ?? 0) ||
        ((first ?? '') < (second ?? '') ? -1 : Number((first ?? '') > (second ?? '')))
    );
}

// value: a version cut in its texts and its numbers, a text first, by turns.
function parts(version: string): readonly string[] {
    return version.split(/(?<digits>\d+)/u);
}

function compared(one: string, other: string): number {
    const [first, second] = [parts(one), parts(other)];
    for (let at = 0; at < Math.max(first.length, second.length); at += 1) {
        const by = at % 2 === 0 ? byLetters : byDigits;
        const apart = by(first[at] ?? '', second[at] ?? '');
        if (apart !== 0) {
            return apart;
        }
    }
    return 0;
}

// value: a Debian version in its epoch, its upstream version and its revision.
function read(version: string): readonly [string, string, string] {
    const colon = version.indexOf(':');
    const rest = version.slice(colon + 1);
    const dash = rest.lastIndexOf('-');
    return [
        colon === -1 ? '0' : version.slice(0, colon),
        dash === -1 ? rest : rest.slice(0, dash),
        dash === -1 ? '' : rest.slice(dash + 1),
    ];
}

// invariant: a manager names a newer version only when it orders after the one held. APT refuses to go back, so the
// order of dpkg decides; Homebrew says itself what it would upgrade, so any other version of it counts. A version not
// known on either side is newer than nothing.
export function newer(way: string, held: string | undefined, now: string | undefined): boolean {
    if (held === undefined || held === '' || now === undefined || now === '') {
        return false;
    }
    if (way !== 'apt') {
        return now !== held;
    }
    const [mine, theirs] = [read(held), read(now)];
    const apart = theirs.map((part, at) => compared(part, mine[at] ?? '')).find((one) => one !== 0);
    return apart !== undefined && apart > 0;
}
