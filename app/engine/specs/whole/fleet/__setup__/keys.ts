import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { rewritten } from './renaming.ts';
import { indentOf, unread } from './yaml.ts';

// value: the root of the repository, the folders this rewrite reads, and those it never enters: the v7 fleet target
// is written in the new words already, and is studio-fleet's bytes.
const root = join(import.meta.dir, '../../../../../..');
const roots = [
    'app/engine',
    'app/cli',
    'core',
    'docs',
    'extensions',
    'primitives',
    'specs',
    'store',
];
const skipped = new Set(['node_modules', '__legacy__', '.artifacts', '__fixtures__/v7']);

const escapedBreak = String.raw`\n`;

function blockOpens(line: string): boolean {
    return /:\s*[|>][-+]?\s*$/u.test(line);
}

function inside(line: string | undefined, opener: string): boolean {
    return line !== undefined && (line.trim() === '' || indentOf(line) > indentOf(opener));
}

// value: one block scalar of a YAML file rewritten as the document it may hold, its trailing blank lines kept.
function scalar(block: readonly string[]): string[] {
    const end = block.findLastIndex((line) => line.trim() !== '');
    return [...rewritten(block.slice(0, end + 1).join('\n')).split('\n'), ...block.slice(end + 1)];
}

// value: each block scalar of a YAML file that holds a document of its own (a case of the schema ledger), rewritten.
function scalars(text: string): string {
    const lines = text.split('\n');
    const out: string[] = [];
    let at = 0;
    while (at < lines.length) {
        const line = lines[at] ?? '';
        out.push(line);
        at += 1;
        if (!blockOpens(line)) {
            continue;
        }
        const start = at;
        while (inside(lines[at], line)) {
            at += 1;
        }
        out.push(...scalar(lines.slice(start, at)));
    }
    return out.join('\n');
}

// value: where a literal opened at `at` ends, at its closing quote; none when it never closes on its line, a quote
// read in a regular expression or a word.
function closing(text: string, at: number): number | undefined {
    const quote = text[at] ?? '';
    let end = at + 1;
    for (;;) {
        const letter = text[end];
        if (letter === undefined || (quote !== '`' && letter === '\n')) {
            return undefined;
        }
        if (letter === quote) {
            return end;
        }
        end += letter === '\\' ? 2 : 1;
    }
}

function literal(body: string, quote: string): string {
    if (!/(?:^|\n|\\n) *(?:app|prefer|deny):/u.test(body) || !/\n|\\n/u.test(body)) {
        return body;
    }
    if (quote === '`' && body.includes('\n')) {
        return rewritten(body);
    }
    return rewritten(body.split(escapedBreak).join('\n')).split('\n').join(escapedBreak);
}

// value: how far a comment that opens at `at` runs, none for no comment there.
function commentEnd(text: string, at: number): number | undefined {
    const two = text.slice(at, at + 2);
    if (two === '//') {
        const end = text.indexOf('\n', at);
        return end === -1 ? text.length : end;
    }
    return two === '/*' ? text.indexOf('*/', at + 2) + 2 : undefined;
}

// value: a TypeScript file's string literals that hold a document, rewritten: a quoted one by its `\n`, a template by
// its lines; comments and every other literal left as they are.
function literals(text: string): string {
    let out = '';
    let at = 0;
    while (at < text.length) {
        const comment = commentEnd(text, at);
        const quote = text[at] ?? '';
        const end = ['"', "'", '`'].includes(quote) ? closing(text, at) : undefined;
        if (comment !== undefined) {
            out += text.slice(at, comment);
            at = comment;
        } else if (end === undefined) {
            out += quote;
            at += 1;
        } else {
            out += quote + literal(text.slice(at + 1, end), quote) + quote;
            at = end + 1;
        }
    }
    return out;
}

// value: every YAML and TypeScript file of the folders this rewrite reads, by its path.
function filesUnder(folder: string): readonly string[] {
    return readdirSync(folder).flatMap((name) => {
        const path = join(folder, name);
        if (skipped.has(name) || [...skipped].some((one) => path.endsWith(`/${one}`))) {
            return [];
        }
        if (statSync(path).isDirectory()) {
            return filesUnder(path);
        }
        return /\.(?:ya?ml|ts)$/u.test(name) && !path.startsWith(import.meta.dir) ? [path] : [];
    });
}

// invariant: the rewrite of lot KEYS (ADR-030) is one pass over the tree: a YAML file as a document and by its block
// scalars, a TypeScript file by its literals; a file is written only when it changed, and each written is said, with
// what it could not read whole.
if (import.meta.main) {
    const changed: string[] = [];
    for (const path of roots.flatMap((one) => filesUnder(join(root, one)))) {
        const text = readFileSync(path, 'utf8');
        const done = path.endsWith('.ts') ? literals(text) : rewritten(scalars(text));
        if (done !== text) {
            writeFileSync(path, done);
            changed.push(relative(root, path));
        }
    }
    process.stdout.write(unread.map((one) => `unread: ${one}\n`).join(''));
    process.stdout.write(`${changed.join('\n')}\n${String(changed.length)} files rewritten\n`);
}
