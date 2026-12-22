// value: a line that hands a text on (`cat > it <<'END'`): nothing before it leaves a quote open, a comment or an escape,
// and its word is a plain one. A here-string (`<<<`) hands on no line.
const handing =
    /^(?<before>(?:[^<'"`\\#]|<(?!<)|'[^']*'|"[^"\\]*")*)<<(?<strip>-?)\s*(?<quote>['"]?)(?<word>\w+)\k<quote>(?=$|[\s;&|)>])(?<after>.*)$/u;

// value: a word that hands a text on, and whether the tabs its lines start with are dropped.
type Handing = { readonly strip: boolean; readonly word: string };

// invariant: a line hands a text on for sure only once, on that line alone, and outside arithmetic.
function handingOf(line: string): Handing | undefined {
    const { after = '', before = '', strip, word = '' } = handing.exec(line)?.groups ?? {};
    const unsure = word === '' || after.includes('<<') || after.endsWith('\\');
    return unsure || /\(\(|\$\[|\blet\b/u.test(before) ? undefined : { strip: strip === '-', word };
}

const tabless = (line: string, strip: boolean): string =>
    strip ? line.replace(/^\t+/u, '') : line;

// invariant: the text a line hands on, its last line included, is known for sure only when a line ends it and none of
// it would start the same one again.
function textAt(all: readonly string[], at: number): readonly string[] | undefined {
    const from = handingOf(all[at] ?? '');
    if (from === undefined) {
        return undefined;
    }
    const { strip, word } = from;
    const rest = all.slice(at + 1).map((line) => tabless(line, strip));
    const text = rest.slice(0, rest.indexOf(word) + 1);
    const again = text.some((line) => line.includes('<<') && line.includes(word));
    return text.length === 0 || again ? undefined : text;
}

const silent = (line: string, at: number): boolean =>
    line === '' || (line.startsWith('#') && !(at === 0 && line.startsWith('#!')));

// value: what runs of a script read with no text in it.
function plainly(all: readonly string[]): readonly string[] {
    return all.map((line) => line.trim()).filter((line, at) => !silent(line, at));
}

// value: what a script does: its lines that run, with no space at their ends, and each text it hands on as it is.
// invariant: where one text cannot be told for sure, no line is taken for a text: a line like a comment is then never
// what the script does, so the guard refuses a change of it rather than let it ship.
export function ran(script: string): readonly string[] {
    const all = script.split('\n');
    const does: string[] = [];
    let from = 0;
    for (const [at, raw] of all.entries()) {
        const line = raw.trim();
        if (at >= from && !silent(line, at)) {
            const hands = line.replaceAll('<<<', '').includes('<<');
            const text = hands ? textAt(all, at) : [];
            if (text === undefined) {
                return plainly(all);
            }
            does.push(line, ...text);
            from = at + 1 + text.length;
        }
    }
    return does;
}
