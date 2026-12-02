import { isScalar, parseAllDocuments } from 'yaml';
import type { Document } from 'yaml';

import { Grower } from './grower.ts';
import { Node, nothing } from './node.ts';
import { escapes, failed, none } from './parsing.ts';
import type { Found } from './parsing.ts';
import { Place } from './place.ts';
import type { Reading } from './reading.ts';
import { screened } from './screen.ts';

// value: why a first document is no YAML the oracle reads, with the line of the oracle where it is known: the
// parser's own error, a word it reads otherwise than go-yaml, or a version other than the one go-yaml reads.
function unread(source: string, first: Document.Parsed): Found | undefined {
    const [error] = first.errors;
    const escape = error === undefined ? escapes(source, first.contents, false) : none;
    const version =
        first.directives?.yaml.explicit === true ? first.directives.yaml.version : '1.1';
    if (error === undefined && escape[1] === '' && version === '1.1') {
        return undefined;
    }
    if (error !== undefined) {
        return failed(source, error);
    }
    return escape[1] === '' ? [1, 'found incompatible YAML document'] : escape;
}

function refuseSecond(place: Place, second: Document.Parsed, reading: Reading): void {
    const marked = second.errors.length === 0 && place.source.startsWith('---', second.range[0]);
    const [line, column] = marked ? place.at(second.range[0]) : [1, 1];
    reading.refuse(
        new Node(nothing, line, column),
        '',
        'strict',
        'it holds a second document: a file is one document',
    );
}

function settled(root: Node, first: Document.Parsed, place: Place): void {
    const { contents } = first;
    if (
        isScalar(contents) &&
        contents.value === '' &&
        contents.type === 'PLAIN' &&
        root.text === ''
    ) {
        [root.line, root.column] = place.next(contents.range?.[0] ?? 0);
    }
}

// invariant: a document is read strictly: one document a file, no anchor, no alias, no merge key, no key written
// twice, every key a plain word. What is refused here is refused before any schema reads the tree.
export function tree(raw: string | Uint8Array, reading: Reading): Node | null {
    const source = screened(raw, reading);
    if (source === undefined) {
        return null;
    }
    const parsed = parseAllDocuments(source.replaceAll(/\r(?!\n)/gu, '\n'), {
        merge: false,
        prettyErrors: false,
        schema: 'failsafe',
        strict: true,
        uniqueKeys: false,
        version: '1.2',
    });
    const documents = Array.isArray(parsed) ? parsed : [];
    const [first, second] = documents;
    if (first === undefined) {
        reading.refuse(null, '', 'unreadable', 'it is empty');
        return null;
    }
    const wrong = unread(source, first);
    if (wrong !== undefined) {
        reading.refuse(
            new Node(nothing, wrong[0], 1),
            '',
            'unreadable',
            `it is not YAML: ${wrong[1]}`,
        );
        return null;
    }
    const place = new Place(source);
    if (second !== undefined) {
        refuseSecond(place, second, reading);
    }
    const root = new Grower(place, reading).grown(first.contents, '');
    settled(root, first, place);
    return root;
}
