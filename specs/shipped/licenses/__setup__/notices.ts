import type { Part } from './parts.ts';

// value: the numbers of a letter in that format, two for one past the first plane, each signed on 16 bits.
function units(letter: string): readonly number[] {
    return [...new Int16Array(new Uint8Array(Buffer.from(letter, 'utf16le')).buffer)];
}

// value: a text as the format of the About window writes it, each letter beyond ASCII by its number.
function escaped(text: string): string {
    return text
        .replaceAll(/[\\{}]/gu, String.raw`\$&`)
        .replaceAll('\t', '    ')
        .replaceAll(/[^\n -~]/gu, (letter) =>
            units(letter)
                .map((unit) => `\\u${String(unit)}?`)
                .join(''),
        )
        .replaceAll('\n', '\\\n');
}

const same = (text: string) => text.replaceAll(/\s+/gu, ' ').trim();

// value: the notices of the parts, as the file macOS shows in the About window: each part with its license, then each
// text once, under the parts that share it.
export function notices(parts: readonly Part[], own: string): string {
    const shared = new Map<string, { readonly names: string[]; readonly text: string }>();
    for (const { name, texts } of parts) {
        for (const text of texts) {
            const held = shared.get(same(text)) ?? { names: [], text };
            shared.set(same(text), held);
            if (!held.names.includes(name)) {
                held.names.push(name);
            }
        }
    }
    const title = (text: string) => `{\\b ${escaped(text)}}\\\n`;
    return [
        String.raw`{\rtf1\ansi\ansicpg1252\deff0{\fonttbl{\f0\fnil HelveticaNeue;}}`,
        String.raw`{\colortbl;\red0\green0\blue0;}{\*\expandedcolortbl;\cssrgb\c0\c0\c0\cname textColor;}`,
        String.raw`\f0\fs18\cf1 `,
        `${title('Spwn')}${escaped(own.trim())}\\\n\\\n`,
        title('What a release holds of other people'),
        ...parts.map(({ license, name, source }) => {
            const row = `${name}: ${license}${source === undefined ? '' : `, source at ${source}`}`;
            return `${escaped(row)}\\\n`;
        }),
        ...[...shared.values()].map(
            ({ names, text }) =>
                `\\\n${title(names.join(', '))}${escaped(text.replaceAll('\r', '').replaceAll(/^\n+|\s+$/gu, ''))}\\\n`,
        ),
        '}\n',
    ].join('\n');
}

// value: the parts a file of notices lists, each by its name and version.
export function listed(file: string): readonly string[] {
    const [, held = ''] = file.split('What a release holds of other people}\\\n');
    const [rows = ''] = held.split('\n\\\n');
    return rows
        .split('\n')
        .filter((row) => row.includes(': '))
        .map((row) => row.slice(0, row.indexOf(': ')));
}
