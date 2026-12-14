import type { Described, Field, Shape } from '../schema/schema.ts';

function width(cell: string): number {
    return Array.from(cell).length;
}

// value: a table of Markdown as the formatter leaves it: each column as wide as its widest cell, three at least.
export function table(head: readonly string[], rows: readonly (readonly string[])[]): string {
    const widths = head.map((_, at) =>
        Math.max(3, ...[head, ...rows].map((row) => width(row[at] ?? ''))),
    );
    const line = (cells: readonly string[], fill: string): string =>
        `${cells.map((cell, at) => `| ${cell}${fill.repeat((widths[at] ?? 3) - width(cell))} `).join('')}|\n`;
    return [
        line(head, ' '),
        line(
            head.map(() => ''),
            '-',
        ),
        ...rows.map((row) => line(row, ' ')),
    ].join('');
}

function heldWord(shape: Shape): string {
    switch (shape.form) {
        case 'object': {
            return shape.noun;
        }
        case 'word': {
            return `one of ${shape.words.map((word) => `\`${word.value}\``).join(', ')}`;
        }
        case 'yes-or-no': {
            return '`true` or `false`';
        }
        default: {
            return 'text';
        }
    }
}

function holds(field: Field): string {
    const listed =
        (field.shape.form === 'list' || field.shape.form === 'map') && field.shape.of !== null;
    const inner = listed && field.shape.of !== null ? field.shape.of : field.shape;
    let said = `${listed ? `${field.shape.form} of ` : ''}${heldWord(inner)}`;
    for (const limit of [...field.shape.limits, ...(listed ? inner.limits : [])]) {
        if (!said.includes(limit.says)) {
            said += `, ${limit.says}`;
        }
    }
    return said;
}

function presence(field: Field): string {
    return field.presence === 'defaulted'
        ? `optional, \`${field.default}\` when absent`
        : field.presence;
}

function titled(noun: string): string {
    return `${noun.charAt(0).toUpperCase()}${noun.slice(1)}`;
}

// value: the part of a page that lists every key of a document, object by object, written from its description:
// what each key holds, whether it is owed, and what it is; then the keys of which exactly one is written, and the
// keys that are gone.
export function keys(described: Described): string {
    const seen = new Set<string>();
    let page = '';
    const section = (shape: Shape, title: string): void => {
        if (seen.has(shape.noun)) {
            return;
        }
        seen.add(shape.noun);
        page += `\n### ${title}\n\n${shape.says}\n\n`;
        page += table(
            ['Key', 'Holds', 'Presence', 'What it is'],
            shape.fields.map((field) => [
                `\`${field.key}\``,
                holds(field),
                presence(field),
                field.says,
            ]),
        );
        for (const group of shape.groups) {
            page += `\nIt ${group.says}: exactly one of \`${group.arms.join('`, `')}\`.\n`;
        }
        for (const field of shape.fields) {
            const inner =
                field.shape.form === 'list' && field.shape.of !== null
                    ? field.shape.of
                    : field.shape;
            if (inner.form === 'object') {
                section(inner, titled(inner.noun));
            }
        }
    };
    const root = described.describe();
    page += `A file opens with \`kind: ${described.named()}\`, and carries no number: one shape is read, and a file that does not fit is refused with its line, its column and what to change.\n`;
    section(root, `The keys of ${root.noun}`);
    const gone = described.gone();
    if (gone.length > 0) {
        page +=
            '\n### The keys that are gone\n\nEach is refused with these words, and nothing under it is read.\n\n';
        for (const hint of gone) {
            page += `- \`${hint.path}\`: ${hint.says}.\n`;
        }
    }
    return page;
}
