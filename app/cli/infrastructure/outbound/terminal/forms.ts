import type {
    Block,
    Cell,
    Mark,
    Refusal,
    Table,
    Tone,
    View,
} from '../../../presentation/ui/view.ts';
import { cell } from '../../../presentation/ui/view.ts';

// value: the escape each tone is written with for a person, and each mark's glyph and tone. A pipe gets neither.
const escapes: Readonly<Record<Tone, string>> = {
    '': '',
    accent: '\u001B[34m',
    error: '\u001B[31m',
    muted: '\u001B[2m',
    ok: '\u001B[32m',
    strong: '\u001B[1m',
    warn: '\u001B[33m',
};
const glyphs: Readonly<Record<Mark, string>> = {
    '': '',
    absent: '○',
    broken: '✕',
    degraded: '◐',
    fine: '●',
};
const marked: Readonly<Record<Mark, Tone>> = {
    '': '',
    absent: 'muted',
    broken: 'error',
    degraded: 'warn',
    fine: 'ok',
};
const reset = '\u001B[0m';

// value: how many characters a text shows, one per code point.
function length(text: string): number {
    return Array.from(text).length;
}

function refused(refusal: Refusal): string {
    return refusal.repair === ''
        ? `${refusal.says}\n`
        : `${refusal.says}\n  ${refusal.leads}: ${refusal.repair}\n`;
}

// value: the record of one block, one per line, its fields apart by one tab, with no escape, no glyph and no padding.
function plainBlock(block: Block): string {
    switch (block.kind) {
        case 'heading': {
            return `${block.text.text}\n`;
        }
        case 'fields': {
            return block.fields.map((field) => `${field.label}\t${field.value.text}\n`).join('');
        }
        case 'table': {
            return block.rows.map((row) => `${row.map((one) => one.text).join('\t')}\n`).join('');
        }
        case 'lines': {
            return block.lines.map((line) => `${line.text}\n`).join('');
        }
        default: {
            return refused(block);
        }
    }
}

// invariant: the plain form, read by `grep` and `cut`, may change; `--json` is the contract.
export function plain(view: View): string {
    return view.blocks.map(plainBlock).join('');
}

function width(of: Cell): number {
    return of.mark === '' ? length(of.text) : length(glyphs[of.mark]) + 1 + length(of.text);
}

function toned(of: Cell): string {
    let said = of.text;
    if (of.mark !== '') {
        said = `${escapes[marked[of.mark]]}${glyphs[of.mark]}${reset} ${said}`;
    }
    return of.tone === '' ? said : `${escapes[of.tone]}${said}${reset}`;
}

function aligned(row: readonly Cell[], widths: readonly number[]): string {
    return row
        .map((one, at) =>
            at < row.length - 1
                ? `${toned(one)}${' '.repeat((widths[at] ?? 0) - width(one))}`
                : toned(one),
        )
        .join('  ');
}

function table(of: Table): string {
    const widths = of.columns.map(length);
    for (const row of of.rows) {
        for (const [at, one] of row.entries()) {
            widths[at] = Math.max(widths[at] ?? 0, width(one));
        }
    }
    const names =
        of.columns.length === 0
            ? ''
            : `${aligned(
                  of.columns.map((name) => cell(name, 'muted')),
                  widths,
              )}\n`;
    return names + of.rows.map((row) => `${aligned(row, widths)}\n`).join('');
}

// value: the human form of one block: aligned, each cell in its tone and after the glyph of its mark, a table under
// the names of its columns.
function humanBlock(block: Block): string {
    switch (block.kind) {
        case 'heading': {
            return `${toned({ ...block.text, tone: 'strong' })}\n`;
        }
        case 'fields': {
            const widest = Math.max(0, ...block.fields.map((field) => length(field.label)));
            return block.fields
                .map((field) => {
                    const label = `${field.label}${' '.repeat(widest - length(field.label))}`;
                    return `${toned(cell(label, 'muted'))}  ${toned(field.value)}\n`;
                })
                .join('');
        }
        case 'table': {
            return table(block);
        }
        case 'lines': {
            return block.lines.map((line) => `${toned(line)}\n`).join('');
        }
        default: {
            return refused({ ...block, says: toned(cell(block.says, 'error')) });
        }
    }
}

// invariant: the human form is the same records, aligned, toned and marked, as `humanBlock` draws each.
export function human(view: View): string {
    return view.blocks.map(humanBlock).join('');
}
