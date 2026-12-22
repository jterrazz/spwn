import { plain } from '@spwn/core/kernel/schema/schema';
import type { Plain } from '@spwn/core/kernel/schema/schema';

import type { File } from '../../contract/documents.ts';

function mapping(value: Plain | undefined): value is ReadonlyMap<string, Plain> {
    return value instanceof Map;
}

function tagsOf(value: Plain | undefined): value is readonly [string, ...string[]] {
    return (
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((tag) => typeof tag === 'string' && tag !== '')
    );
}

// invariant: the card lists only names of vault entries, never the values a login would need.
function accountsOf(value: Plain | undefined): Readonly<Record<string, string>> {
    if (!mapping(value)) {
        throw new TypeError('a job must name its accounts');
    }
    const accounts: Record<string, string> = {};
    for (const [name, reference] of value) {
        if (
            !/^[a-z][a-z0-9-]*$/u.test(name) ||
            typeof reference !== 'string' ||
            !/^vault:[a-z][a-z0-9-]*$/u.test(reference)
        ) {
            throw new TypeError('a job names each account by its vault reference');
        }
        accounts[name] = reference;
    }
    return accounts;
}

// value: the job card beside a shipped Machinefile. The first tag is the sector.
export function jobOf(raw: Uint8Array): Omit<File, 'name' | 'summary'> {
    const card = plain(raw);
    if (!mapping(card)) {
        throw new TypeError('a job card must be a mapping');
    }
    const icon = card.get('icon');
    const system = card.get('system');
    const proof = card.get('proof');
    const tags = card.get('tags');
    if (
        typeof icon !== 'string' ||
        icon === '' ||
        (system !== 'linux' && system !== 'macos') ||
        (proof !== 'preview' && proof !== 'proven') ||
        !tagsOf(tags)
    ) {
        throw new TypeError('a job needs an icon, a system, a proof status and tags');
    }
    return {
        icon,
        system,
        proof,
        tags,
        sector: tags[0],
        accounts: accountsOf(card.get('accounts')),
    };
}
