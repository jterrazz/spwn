import { defineDisplay, escaped, isDocument } from '@spwn/extension';

import type { Usage } from './contract.ts';

function isUsage(document: unknown): document is Usage {
    return (
        isDocument(document) &&
        typeof Reflect.get(document, 'machine') === 'string' &&
        typeof Reflect.get(document, 'used') === 'number' &&
        typeof Reflect.get(document, 'free') === 'number'
    );
}

/** The tab of what a machine keeps, drawn from the document `storage.usage` answers, and from nothing else. */
export const storage = defineDisplay('storage', isUsage, (document) => {
    const total = document.used + document.free;
    return `<section class="storage"><h1>Storage of ${escaped(document.machine)}</h1><meter max="${String(total)}" value="${String(document.used)}"></meter><p>${String(document.free)} MB free of ${String(total)}, ${String(document.images)} MB of images on the host</p></section>`;
});
