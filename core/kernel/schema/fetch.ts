import { scanBlockScalar } from './blocks.ts';
import { code, skip } from './characters.ts';
import { scanDirective } from './directives.ts';
import { scanPlainScalar } from './plain.ts';
import {
    decreaseFlowLevel,
    increaseFlowLevel,
    insertToken,
    keyValid,
    removeSimpleKey,
    rollIndent,
    saveSimpleKey,
    unrollIndent,
} from './queue.ts';
import { scanFlowScalar } from './quoted.ts';
import { markOf, origin, scannerError, tokenOf } from './scan.ts';
import type { Scan, TokenKind } from './scan.ts';
import { scanAnchor, scanTag } from './tags.ts';

// value: one indicator passed, as the token it is.
function indicator(p: Scan, kind: TokenKind, width = 1): void {
    const start = markOf(p);
    for (let k = 0; k < width; k++) {
        skip(p);
    }
    insertToken(p, -1, tokenOf(kind, start, markOf(p)));
}

export function fetchStreamStart(p: Scan): void {
    p.indent = -1;
    p.simpleKeys.push({ mark: origin, possible: false, required: false, tokenNumber: 0 });
    p.simpleKeyAllowed = true;
    p.streamStartProduced = true;
    insertToken(p, -1, tokenOf('stream-start', markOf(p), markOf(p)));
}

// invariant: the stream, a directive and a document mark each end every open block and the key that waits.
function closeBlocks(p: Scan): void {
    unrollIndent(p, -1, markOf(p));
    removeSimpleKey(p);
    p.simpleKeyAllowed = false;
}

export function fetchStreamEnd(p: Scan): void {
    if (p.column !== 0) {
        p.column = 0;
        p.line++;
    }
    closeBlocks(p);
    insertToken(p, -1, tokenOf('stream-end', markOf(p), markOf(p)));
}

export function fetchDirective(p: Scan): void {
    closeBlocks(p);
    insertToken(p, -1, scanDirective(p));
}

export function fetchDocumentIndicator(p: Scan, kind: TokenKind): void {
    closeBlocks(p);
    indicator(p, kind, 3);
}

export function fetchFlowCollectionStart(p: Scan, kind: TokenKind): void {
    saveSimpleKey(p);
    increaseFlowLevel(p);
    p.simpleKeyAllowed = true;
    indicator(p, kind);
}

export function fetchFlowCollectionEnd(p: Scan, kind: TokenKind): void {
    removeSimpleKey(p);
    decreaseFlowLevel(p);
    p.simpleKeyAllowed = false;
    indicator(p, kind);
}

export function fetchFlowEntry(p: Scan): void {
    removeSimpleKey(p);
    p.simpleKeyAllowed = true;
    indicator(p, 'flow-entry');
}

export function fetchBlockEntry(p: Scan): void {
    if (p.flowLevel === 0) {
        if (!p.simpleKeyAllowed) {
            throw scannerError(
                p,
                markOf(p),
                'block sequence entries are not allowed in this context',
            );
        }
        rollIndent(p, 'block-sequence-start', markOf(p));
    }
    removeSimpleKey(p);
    p.simpleKeyAllowed = true;
    indicator(p, 'block-entry');
}

export function fetchKey(p: Scan): void {
    if (p.flowLevel === 0) {
        if (!p.simpleKeyAllowed) {
            throw scannerError(p, markOf(p), 'mapping keys are not allowed in this context');
        }
        rollIndent(p, 'block-mapping-start', markOf(p));
    }
    removeSimpleKey(p);
    p.simpleKeyAllowed = p.flowLevel === 0;
    indicator(p, 'key');
}

// invariant: `yaml_parser_fetch_value`: a `:` after a key written without `?` puts the key's token, and the opening
// of its block, back where the key began; any other `:` follows a key written with `?`.
export function fetchValue(p: Scan): void {
    const key = p.simpleKeys.at(-1);
    if (key !== undefined && keyValid(p, key)) {
        insertToken(p, key.tokenNumber - p.tokensParsed, tokenOf('key', key.mark, key.mark));
        rollIndent(p, 'block-mapping-start', key.mark, key.tokenNumber);
        key.possible = false;
        p.simpleKeysByToken.delete(key.tokenNumber);
        p.simpleKeyAllowed = false;
    } else {
        if (p.flowLevel === 0) {
            if (!p.simpleKeyAllowed) {
                throw scannerError(p, markOf(p), 'mapping values are not allowed in this context');
            }
            rollIndent(p, 'block-mapping-start', markOf(p));
        }
        p.simpleKeyAllowed = p.flowLevel === 0;
    }
    indicator(p, 'value');
}

export function fetchAnchor(p: Scan, kind: 'alias' | 'anchor'): void {
    saveSimpleKey(p);
    p.simpleKeyAllowed = false;
    insertToken(p, -1, scanAnchor(p, kind));
}

export function fetchTag(p: Scan): void {
    saveSimpleKey(p);
    p.simpleKeyAllowed = false;
    insertToken(p, -1, scanTag(p));
}

export function fetchBlockScalar(p: Scan, literal: boolean): void {
    removeSimpleKey(p);
    p.simpleKeyAllowed = true;
    insertToken(p, -1, scanBlockScalar(p, literal));
}

export function fetchFlowScalar(p: Scan, quote: string): void {
    saveSimpleKey(p);
    p.simpleKeyAllowed = false;
    insertToken(p, -1, scanFlowScalar(p, code(quote)));
}

export function fetchPlainScalar(p: Scan): void {
    saveSimpleKey(p);
    p.simpleKeyAllowed = false;
    insertToken(p, -1, scanPlainScalar(p));
}
