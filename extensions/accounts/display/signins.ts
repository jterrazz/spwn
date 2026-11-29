import { defineDisplay, escaped, isDocument } from '@spwn/extension';

import type { SignIns } from './contract.ts';

function isSignIns(document: unknown): document is SignIns {
    return (
        isDocument(document) &&
        typeof Reflect.get(document, 'machine') === 'string' &&
        Array.isArray(Reflect.get(document, 'signins'))
    );
}

/** The tab of the sign-ins of a machine, drawn from the document `accounts.list` answers, and from nothing else. */
export const signins = defineDisplay('signins', isSignIns, (document) => {
    const rows = document.signins
        .map(
            (account) =>
                `<li class="${escaped(account.state)}"><strong>${escaped(account.label)}</strong> ${escaped(account.state)} ${escaped(account.who)}</li>`,
        )
        .join('');
    return `<section class="signins"><h1>Sign-ins of ${escaped(document.machine)}</h1><ul>${rows}</ul></section>`;
});
