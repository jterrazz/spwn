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
// it is, and the last says when the stream has no final newline.

export function stream(label: string, text: string): string[] {
    if (text === '') {
        return [];
    }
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
