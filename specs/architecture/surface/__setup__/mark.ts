import { createHash } from 'node:crypto';

// value: the mark of a surface: the sha256 of its `api.txt`, written as the link's channels write theirs.
export function markOf(surface: string): string {
    return `sha256:${createHash('sha256').update(surface).digest('hex')}`;
}

// invariant: the mark is declared a text, never its own literal type, so the surface it is the hash of does not carry it.
export function markModule(surface: string): string {
    return [
        '/** The mark of the extension surface this build is written against, the sha256 of `packages/core/extension/api.txt`; written by `make generate`. A face and an engine of two marks are of two builds. */',
        'export const mark =',
        `    '${markOf(surface)}' as string;`,
        '',
    ].join('\n');
}
