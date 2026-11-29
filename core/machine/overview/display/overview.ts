import { definePage, escaped, isDocument } from '@spwn/extension';

import type { Overview } from './contract.ts';

function isOverview(document: unknown): document is Overview {
    return (
        isDocument(document) &&
        typeof Reflect.get(document, 'machine') === 'string' &&
        Array.isArray(Reflect.get(document, 'findings'))
    );
}

/** The body of the core's own page, written the way an extension writes one: what a machine needs from its owner. */
export const overview = definePage('overview', isOverview, (document) => {
    const findings = document.findings
        .map(
            (finding) =>
                `<li>${escaped(finding.says)} <code>${escaped(finding.repair)}</code></li>`,
        )
        .join('');
    const body = findings === '' ? '<p>Nothing needs you.</p>' : `<ul>${findings}</ul>`;
    return `<section class="overview"><h1>${escaped(document.machine)}</h1>${body}</section>`;
});
