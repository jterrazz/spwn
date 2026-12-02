import { marker } from './value.ts';

export type Span = readonly [number, number];

// value: the shapes that name their issuer (GitHub, GitLab, Anthropic and any `sk-` key, Stripe, npm, a container
// registry, DigitalOcean, Slack, a Google API key, an AWS access key), the JWT aside: it is read by `jwtAt`. None is
// ever a machine's own data. The npm and registry prefixes are spelt with a class so the word reads as the token's
// prefix, not as the tool.
const issuers: readonly string[] = [
    String.raw`\bgh[opusr]_[A-Za-z0-9_]+`,
    String.raw`\bgithub_pat_[A-Za-z0-9_]+`,
    String.raw`\bsk-ant-[A-Za-z0-9_-]+`,
    String.raw`\bsk-[A-Za-z0-9_-]{16,}`,
    String.raw`\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}`,
    String.raw`\b[n]pm_[A-Za-z0-9]{36}\b`,
    String.raw`\bglpat-[A-Za-z0-9_-]{20,}`,
    String.raw`\b[d]ckr_pat_[A-Za-z0-9_-]{20,}`,
    String.raw`\bdop_v1_[a-f0-9]{64}\b`,
    String.raw`\bAIza[0-9A-Za-z_-]{35}`,
    String.raw`\bxox[abposr]-[A-Za-z0-9-]+`,
    String.raw`\bxapp-[A-Za-z0-9-]+`,
    String.raw`\bAKIA[0-9A-Z]{16}\b`,
    '-----BEGIN [A-Z ]*PRIVATE KEY-----',
];

const issuer = issuers.join('|');

function isWordLetter(code: number): boolean {
    return (
        (code >= 0x30 && code <= 0x39) ||
        (code >= 0x41 && code <= 0x5a) ||
        (code >= 0x61 && code <= 0x7a) ||
        code === 0x5f
    );
}

function isTokenLetter(code: number): boolean {
    return isWordLetter(code) || code === 0x2d;
}

function letterAt(text: string, at: number): number {
    return text.codePointAt(at) ?? -1;
}

function runEnd(text: string, from: number): number {
    let at = from;
    while (at < text.length && isTokenLetter(letterAt(text, at))) {
        at += 1;
    }
    return at;
}

function jwtStart(text: string, from: number, to: number): number {
    for (let at = from; at + 3 <= to; at += 1) {
        if (text.startsWith('eyJ', at) && (at === 0 || !isWordLetter(letterAt(text, at - 1)))) {
            return at;
        }
    }
    return -1;
}

// invariant: the oracle's JWT shape, `\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*`, read in one pass: its
// first part runs to the end of its run of token letters, since a dot is none of them, so a match is a run that holds
// `eyJ` at a word's start, then a dot, a run that is not empty, a dot, and the run after it. The leftmost such start
// at or after `from` is the oracle's leftmost match. A backtracking engine reads the pattern in quadratic time on a
// text of many starts; this scan reads each letter at most twice.
function jwtAt(text: string, from: number): Span | undefined {
    let start = from;
    while (start < text.length) {
        if (!isTokenLetter(letterAt(text, start))) {
            start += 1;
            continue;
        }
        const end = runEnd(text, start);
        const second = text.charAt(end) === '.' ? runEnd(text, end + 1) : end;
        if (second > end + 1 && text.charAt(second) === '.') {
            const at = jwtStart(text, start, end);
            if (at !== -1) {
                return [at, runEnd(text, second + 1)];
            }
        }
        start = end;
    }
    return undefined;
}

function patternAt(pattern: RegExp, text: string, from: number): Span | undefined {
    pattern.lastIndex = from;
    const found = pattern.exec(text);
    return found === null ? undefined : [found.index, found.index + found[0].length];
}

function first(byPattern: Span | undefined, byScan: Span | undefined): Span | undefined {
    if (byScan === undefined || (byPattern !== undefined && byPattern[0] < byScan[0])) {
        return byPattern;
    }
    return byScan;
}

// value: every shape that names its issuer, leftmost first and apart, as the oracle's one pattern finds them; the
// next match of each reader is kept while it lies ahead, so the text is read once. The pattern, whose place a search
// moves, is each call's own.
export function issuedSpans(text: string): readonly Span[] {
    const spans: Span[] = [];
    const pattern = new RegExp(issuer, 'gu');
    let byPattern = patternAt(pattern, text, 0);
    let byScan = jwtAt(text, 0);
    for (let next = first(byPattern, byScan); next !== undefined; next = first(byPattern, byScan)) {
        spans.push(next);
        const from = Math.max(next[1], next[0] + 1);
        if (byPattern !== undefined && byPattern[0] < from) {
            byPattern = patternAt(pattern, text, from);
        }
        if (byScan !== undefined && byScan[0] < from) {
            byScan = jwtAt(text, from);
        }
    }
    return spans;
}

export function replaced(text: string, spans: readonly Span[]): string {
    if (spans.length === 0) {
        return text;
    }
    let words = '';
    let last = 0;
    for (const [start, end] of spans) {
        words += text.slice(last, start) + marker;
        last = end;
    }
    return words + text.slice(last);
}
