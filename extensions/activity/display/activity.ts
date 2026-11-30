import { definePage, escaped, isDocument } from '@spwn/extension';

import type { Activity } from './contract.ts';

function isActivity(document: unknown): document is Activity {
    return (
        isDocument(document) &&
        typeof Reflect.get(document, 'machine') === 'string' &&
        typeof Reflect.get(document, 'now') === 'number' &&
        typeof Reflect.get(document, 'peak') === 'number' &&
        typeof Reflect.get(document, 'mean') === 'number' &&
        Array.isArray(Reflect.get(document, 'samples'))
    );
}

/** The body of the page of how hard a machine works, drawn from the document `activity.show` answers, and from nothing else. */
export const activity = definePage('activity', isActivity, (document) => {
    const bars = document.samples
        .map(
            (sample) =>
                `<li title="${escaped(sample.at)}"><meter max="100" value="${String(sample.busy)}"></meter></li>`,
        )
        .join('');
    const history = bars === '' ? '<p>Not sampled yet.</p>' : `<ol>${bars}</ol>`;
    return `<section class="activity"><h1>Activity of ${escaped(document.machine)}</h1><p>${String(document.now)}% busy, ${String(document.peak)}% at its peak, ${String(document.mean)}% on average</p>${history}</section>`;
});
