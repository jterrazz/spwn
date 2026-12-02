import { isAlias, isNode, isScalar } from 'yaml';

import { resolve, shortTag } from './resolve.ts';

// value: what a place of the parsed text says of itself: where it is written, and the properties and the type it
// is written with. A place that is no node of the parser has none of them.
export type View = {
    readonly anchor: string | undefined;
    readonly range: null | readonly [number, number, number];
    readonly tag: string | undefined;
    readonly type: string | undefined;
    readonly value: unknown;
};

export function viewOf(yaml: unknown): View {
    if (!isNode(yaml)) {
        return {
            anchor: undefined,
            range: null,
            tag: undefined,
            type: undefined,
            value: undefined,
        };
    }
    return {
        anchor: isAlias(yaml) ? undefined : yaml.anchor,
        range: yaml.range ?? null,
        tag: yaml.tag,
        type: isScalar(yaml) ? yaml.type : undefined,
        value: isScalar(yaml) ? yaml.value : undefined,
    };
}

export function rangeOnly(range: View['range']): View {
    return { anchor: undefined, range, tag: undefined, type: undefined, value: undefined };
}

const quoted = new Set(['BLOCK_FOLDED', 'BLOCK_LITERAL', 'QUOTE_DOUBLE', 'QUOTE_SINGLE']);

function explicit(tag: string | undefined): string {
    return tag === undefined || tag === '!' ? '' : shortTag(tag);
}

export function scalarTag(node: View): string {
    const tag = explicit(node.tag);
    if (tag !== '') {
        return tag;
    }
    const written = typeof node.value === 'string' ? node.value : '';
    if (quoted.has(node.type ?? '')) {
        return '!!str';
    }
    return written === '<<' ? '!!merge' : resolve(written);
}
