// value: what a TOML text outside Spwn's blocks says of an MCP server's name: nothing (`free`), a server of the
// owner's under it (`owner`), or a form Spwn does not read for sure, where a table it wrote could repeat his
// (`unsure`).
export type Claim = 'free' | 'owner' | 'unsure';

// value: a key of TOML read from a position: its parts, bare or quoted, joined by dots with spaces around them, and
// where it ends; none when no key is there.
type Key = { readonly parts: readonly string[]; readonly end: number };

function spaces(text: string, at: number): number {
    let index = at;
    while (text[index] === ' ' || text[index] === '\t') {
        index += 1;
    }
    return index;
}

// value: one part of a key from a position, bare, a basic string read as JSON reads it, or a literal string.
function partAt(
    text: string,
    at: number,
): undefined | { readonly part: string; readonly end: number } {
    if (text[at] === '"') {
        let index = at + 1;
        while (index < text.length && text[index] !== '"') {
            index += text[index] === '\\' ? 2 : 1;
        }
        if (index >= text.length) {
            return undefined;
        }
        try {
            const part: unknown = JSON.parse(text.slice(at, index + 1));
            return typeof part === 'string' ? { end: index + 1, part } : undefined;
        } catch {
            return undefined;
        }
    }
    if (text[at] === "'") {
        const close = text.indexOf("'", at + 1);
        return close === -1 ? undefined : { end: close + 1, part: text.slice(at + 1, close) };
    }
    const bare = /^[A-Za-z0-9_-]+/u.exec(text.slice(at))?.[0];
    return bare === undefined ? undefined : { end: at + bare.length, part: bare };
}

function keyAt(text: string, at: number): Key | undefined {
    const parts: string[] = [];
    let index = at;
    for (;;) {
        const read = partAt(text, spaces(text, index));
        if (read === undefined) {
            return undefined;
        }
        parts.push(read.part);
        index = spaces(text, read.end);
        if (text[index] !== '.') {
            return { end: index, parts };
        }
        index += 1;
    }
}

// value: where a value's reading stands at a line's end: the brackets and braces still open, and the multi-line
// string still open, so the lines that continue it are never read as tables or keys.
type Open = { depth: number; string: "'''" | '"""' | undefined };

// value: the position after a one-line string that opens at the position given, its escapes skipped in a basic one.
function pastString(text: string, at: number): number {
    const quote = text[at];
    let index = at + 1;
    while (index < text.length && text[index] !== quote) {
        index += quote === '"' && text[index] === '\\' ? 2 : 1;
    }
    return index + 1;
}

// value: the position after one token of a value, the open state carried; none at a comment, which ends the line.
function pastToken(text: string, at: number, open: Open): number | undefined {
    const char = text[at];
    if (char === '#') {
        return undefined;
    }
    const triple = ['"""', "'''"].find((one) => text.startsWith(one, at));
    if (triple === '"""' || triple === "'''") {
        open.string = triple;
        return at + 3;
    }
    if (char === '"' || char === "'") {
        return pastString(text, at);
    }
    open.depth += char === '[' || char === '{' ? 1 : 0;
    open.depth -= char === ']' || char === '}' ? 1 : 0;
    return at + 1;
}

// value: a value read from a position to the line's end, strings and comments skipped, its open state carried.
function scan(text: string, at: number, open: Open): void {
    let index: number | undefined = at;
    while (index !== undefined && index < text.length) {
        if (open.string === undefined) {
            index = pastToken(text, index, open);
        } else {
            const close = text.indexOf(open.string, index);
            open.string = close === -1 ? open.string : undefined;
            index = close === -1 ? undefined : close + 3;
        }
    }
}

const start = /^# >>> spwn mcp \S+ >>>$/u;
const end = /^# <<< spwn mcp \S+ <<<$/u;

// value: what a table's header line says: its key and whether it opens an array of tables; none for a line that is no
// header Spwn reads.
function headerOf(
    line: string,
): undefined | { readonly parts: readonly string[]; readonly array: boolean } {
    const array = line.startsWith('[[');
    const key = keyAt(line, array ? 2 : 1);
    const close = array ? ']]' : ']';
    if (key === undefined || !line.startsWith(close, key.end)) {
        return undefined;
    }
    return /^\s*(?:#.*)?$/u.test(line.slice(key.end + close.length))
        ? { array, parts: key.parts }
        : undefined;
}

// value: what a key's full path says of the server's name: its own table or a key under it is the owner's, the
// table `mcp_servers` given whole as a value or an array is a form Spwn does not extend.
function claimOf(parts: readonly string[], name: string, whole: boolean): Claim {
    if (parts[0] !== 'mcp_servers') {
        return 'free';
    }
    if (parts.length === 1) {
        return whole ? 'unsure' : 'free';
    }
    return parts[1] === name ? 'owner' : 'free';
}

// value: where the reading of a TOML text stands: the table its lines are in, whether they are inside one of Spwn's
// blocks, whether a line made it unsure, and what of a value is still open.
type Reading = { table: readonly string[]; inBlock: boolean; unsure: boolean; readonly open: Open };

// value: whether a line is one of Spwn's markers, read so: a start inside a block or an end outside one is out of its
// pair, and makes the text unsure.
function marker(line: string, reading: Reading): boolean {
    const opens = start.test(line);
    if (!opens && !end.test(line)) {
        return false;
    }
    reading.unsure ||= reading.inBlock === opens;
    reading.inBlock = opens;
    return true;
}

function header(line: string, name: string, reading: Reading): Claim {
    const read = headerOf(line);
    if (read === undefined) {
        reading.table = ['?'];
        return line.includes('mcp_servers') ? 'unsure' : 'free';
    }
    reading.table = read.parts;
    return claimOf(read.parts, name, read.array);
}

function keyed(line: string, name: string, reading: Reading): Claim {
    const key = keyAt(line, 0);
    if (key === undefined || line[key.end] !== '=') {
        return line.includes('mcp_servers') ? 'unsure' : 'free';
    }
    scan(line, key.end + 1, reading.open);
    return claimOf([...reading.table, ...key.parts], name, true);
}

// value: what one line says of the server's name, its reading carried.
function lineClaim(raw: string, name: string, reading: Reading): Claim {
    const line = raw.replace(/\r$/u, '');
    const { open } = reading;
    if (open.string !== undefined || open.depth > 0) {
        scan(line, 0, open);
        return 'free';
    }
    const trimmed = line.trim();
    if (marker(line, reading) || reading.inBlock || trimmed === '' || trimmed.startsWith('#')) {
        return 'free';
    }
    return trimmed.startsWith('[') ? header(trimmed, name, reading) : keyed(trimmed, name, reading);
}

// invariant: outside Spwn's blocks, the owner's MCP server is seen in every form TOML writes it: a table header naming
// `mcp_servers.<name>`, bare or quoted, with spaces, a comment or a sub-table after it; a key `<name>` or `"<name>"`
// under `[mcp_servers]`; a dotted key `mcp_servers.<name>...` at the root. A line naming `mcp_servers` that Spwn does
// not read, `mcp_servers` given whole as a value, an array of its tables, or Spwn's markers out of their pairs, make the
// text unsure, and an unsure text is left as it is.
export function claimed(text: string, name: string): Claim {
    const reading: Reading = {
        inBlock: false,
        open: { depth: 0, string: undefined },
        table: [],
        unsure: false,
    };
    for (const line of text.split('\n')) {
        const claim = lineClaim(line, name, reading);
        if (claim === 'owner') {
            return claim;
        }
        reading.unsure ||= claim === 'unsure';
    }
    return reading.unsure || reading.inBlock || reading.open.string !== undefined
        ? 'unsure'
        : 'free';
}
