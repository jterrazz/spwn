import { defineDisplay, escaped, isDocument } from '@spwn/extension';

import type { Overview } from './contract.ts';

function isOverview(document: unknown): document is Overview {
    return (
        isDocument(document) &&
        typeof Reflect.get(document, 'machine') === 'string' &&
        Array.isArray(Reflect.get(document, 'findings'))
    );
}

/** The core's own tab, declared the way an extension declares one: what a machine needs from its owner. */
export const overview = defineDisplay('overview', isOverview, (document) => {
    const findings = document.findings
        .map(
            (finding) =>
                `<li>${escaped(finding.says)} <code>${escaped(finding.repair)}</code></li>`,
        )
        .join('');
    const body = findings === '' ? '<p>Nothing needs you.</p>' : `<ul>${findings}</ul>`;
    return `<section class="overview"><h1>${escaped(document.machine)}</h1>${body}</section>`;
});
