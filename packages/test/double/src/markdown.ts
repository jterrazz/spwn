// value: the longest run of lines a fenced block may hold without a blank line, which the prose gate of the toolchain
// reads: a longer stream is written as several blocks, the later ones said to continue.

const breath = 15;

export function code(text: string): string {
    const longest = Math.max(0, ...[...text.matchAll(/`+/gu)].map((run) => run[0].length));
    const mark = '`'.repeat(longest + 1);
    const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
    return `${mark}${pad}${text}${pad}${mark}`;
}

export function fence(text: string, language: string): string {
    const longest = Math.max(2, ...[...text.matchAll(/`{3,}/gu)].map((run) => run[0].length));
    const mark = '`'.repeat(longest + 1);
    return `${mark}${language}\n${text.endsWith('\n') ? text : `${text}\n`}${mark}`;
}

// invariant: a stream is written byte for byte: in blocks of fifteen lines at most, each after a line that says whose
// it is, and the last says when the stream has no final newline. What ends a line unseen, a carriage return or a space,
// is written as a sign the first line explains: a formatter would take it out of the page.

function seen(text: string): string {
    return text
        .replaceAll('\r', '\u{240D}')
        .replaceAll(/ +$/gmu, (found) => '\u{2420}'.repeat(found.length));
}

export function stream(named: string, raw: string): string[] {
    if (raw === '') {
        return [];
    }
    const text = seen(raw);
    const signs = [
        ...(text.includes('\u{240D}') ? ['\u{240D} is a carriage return'] : []),
        ...(text.includes('\u{2420}') ? ['\u{2420} is a space'] : []),
    ];
    const label = signs.length === 0 ? named : `${named} (${signs.join(', ')})`;
    const lines = text.endsWith('\n') ? text.slice(0, -1).split('\n') : text.split('\n');
    const chunks = Array.from({ length: Math.ceil(lines.length / breath) }, (_, at) =>
        lines.slice(at * breath, (at + 1) * breath),
    );
    return chunks.flatMap((chunk, at) => {
        const last = at === chunks.length - 1;
        const open = at === 0 ? label : `${label}, continued`;
        const closed = last && !text.endsWith('\n') ? ' (with no final newline)' : '';
        return [`${open}${closed}:`, fence(chunk.join('\n'), 'text')];
    });
}

export function heading(level: number, title: string): string {
    return `${'#'.repeat(level)} ${title}`;
}

export function bullets(items: readonly string[]): string {
    return items.map((item) => `- ${item}`).join('\n');
}

export function many(count: number, noun: string): string {
    return `${count} ${noun}${count === 1 ? '' : 's'}`;
}

export function page(blocks: readonly string[]): string {
    return `${blocks.join('\n\n')}\n`;
}
