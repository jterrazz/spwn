import {
    at,
    code,
    isAlpha,
    isBlank,
    isBlankz,
    isBreak,
    isBreakz,
    isDigit,
    need,
    read,
    skip,
    skipLine,
    textOf,
} from './characters.ts';
import { markOf, scannerError, tokenOf } from './scan.ts';
import type { Mark, Scan, Token } from './scan.ts';
import { scanTagHandle, scanTagUri } from './tags.ts';

function blanks(p: Scan): void {
    need(p, 1);
    while (isBlank(p)) {
        skip(p);
        need(p, 1);
    }
}

function name(p: Scan, start: Mark): string {
    need(p, 1);
    const into: number[] = [];
    while (isAlpha(at(p))) {
        read(p, into);
        need(p, 1);
    }
    if (into.length === 0) {
        throw scannerError(p, start, 'could not find expected directive name');
    }
    if (!isBlankz(p)) {
        throw scannerError(p, start, 'found unexpected non-alphabetical character');
    }
    return textOf(into);
}

// value: one number of a version, of two digits at most.
function versionNumber(p: Scan, start: Mark): number {
    need(p, 1);
    let value = 0;
    let length = 0;
    while (isDigit(at(p))) {
        length++;
        if (length > 2) {
            throw scannerError(p, start, 'found extremely long version number');
        }
        value = value * 10 + (at(p) - code('0'));
        skip(p);
        need(p, 1);
    }
    if (length === 0) {
        throw scannerError(p, start, 'did not find expected version number');
    }
    return value;
}

function version(p: Scan, start: Mark): Token {
    blanks(p);
    const major = versionNumber(p, start);
    if (at(p) !== code('.')) {
        throw scannerError(p, start, "did not find expected digit or '.' character");
    }
    skip(p);
    const minor = versionNumber(p, start);
    return tokenOf('version-directive', start, markOf(p), { major, minor });
}

function tag(p: Scan, start: Mark): Token {
    blanks(p);
    const handle = scanTagHandle(p, true, start);
    need(p, 1);
    if (!isBlank(p)) {
        throw scannerError(p, start, 'did not find expected whitespace');
    }
    while (isBlank(p)) {
        skip(p);
        need(p, 1);
    }
    const prefix = scanTagUri(p, [], start);
    need(p, 1);
    if (!isBlankz(p)) {
        throw scannerError(p, start, 'did not find expected whitespace or line break');
    }
    return tokenOf('tag-directive', start, markOf(p), { prefix, value: handle });
}

function directive(p: Scan, start: Mark): Token {
    const named = name(p, start);
    if (named === 'YAML') {
        return version(p, start);
    }
    if (named === 'TAG') {
        return tag(p, start);
    }
    throw scannerError(p, start, 'found unknown directive name');
}

// invariant: `yaml_parser_scan_directive`: `%YAML 1.1` or `%TAG !handle! prefix`, and nothing after it on its line
// but a comment.
export function scanDirective(p: Scan): Token {
    const start = markOf(p);
    skip(p);
    const token = directive(p, start);
    blanks(p);
    if (at(p) === code('#')) {
        while (!isBreakz(p)) {
            skip(p);
            need(p, 1);
        }
    }
    if (!isBreakz(p)) {
        throw scannerError(p, start, 'did not find expected comment or line break');
    }
    if (isBreak(p)) {
        need(p, 2);
        skipLine(p);
    }
    return token;
}
