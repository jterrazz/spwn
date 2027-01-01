import type { Documents } from '../../../../application/gateway/documents.ts';
import { documentOf, record, text, uniqueNames } from './drafts.ts';

export type Definition = {
    internal?: boolean;
    plugins?: string[];
    summary?: string;
    requires?: string[];
    methods?: string[];
};

// invariant: the editor reads only catalogue metadata. Installers and their scripts stay inert.
export function definition(source: string, kind: string, documents: Documents): Definition {
    const doc: unknown = documentOf(source, documents);
    if (!record(doc) || doc.kind !== kind) {
        throw new Error(`Expected kind: ${kind}.`);
    }
    const result: Definition = {};
    if (text(doc.summary)) {
        result.summary = doc.summary;
    }
    if (typeof doc.internal === 'boolean') {
        result.internal = doc.internal;
    }
    for (const key of ['requires', 'plugins'] as const) {
        if (doc[key] === undefined) {
            continue;
        }
        if (!uniqueNames(doc[key])) {
            throw new Error(`Use a list of unique names for ${key}.`);
        }
        result[key] = doc[key];
    }
    if (record(doc.app) && record(doc.app.install)) {
        result.methods = Object.keys(doc.app.install).toSorted();
    }
    return result;
}
