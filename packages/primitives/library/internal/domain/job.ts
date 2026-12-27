import { plain } from '@spwn/core/kernel/schema/schema';
import type { Plain } from '@spwn/core/kernel/schema/schema';

import type { File, Start } from '../../contract/documents.ts';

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

function textOf(value: Plain | undefined): value is string {
    return typeof value === 'string' && value.trim() !== '';
}

// invariant: a job waits only for accounts its card names, so a person is never told to sign in to something else.
function startOf(value: Plain | undefined, accounts: Readonly<Record<string, string>>): Start {
    const waits = mapping(value) ? value.get('waits') : undefined;
    const sample = mapping(value) ? value.get('sample') : undefined;
    if (
        !Array.isArray(waits) ||
        !waits.every((one) => typeof one === 'string' && Object.hasOwn(accounts, one)) ||
        !textOf(sample)
    ) {
        throw new TypeError(
            'a job says which of its accounts it waits for and what its sample does',
        );
    }
    return { waits: waits.map(String), sample };
}

// value: the skills a card shows, by their names alone: the sentence of each is the one of the plugin that installs it.
function shownBy(value: Plain | undefined): readonly string[] {
    if (value === undefined) {
        return [];
    }
    if (!Array.isArray(value) || value.length === 0 || !value.every(textOf)) {
        throw new TypeError('a job names the skills it shows, one name each');
    }
    return value;
}

// value: a job card as it is read: what the tree lists of it, and how the job starts and the names of the skills it
// shows, which its own page says.
export type Job = {
    readonly listed: Omit<File, 'name' | 'summary'>;
    readonly skills: readonly string[];
    readonly start: Start;
};

// value: the job card beside a shipped Machinefile. The first tag is the sector.
export function jobOf(raw: Uint8Array): Job {
    const card = plain(raw);
    if (!mapping(card)) {
        throw new TypeError('a job card must be a mapping');
    }
    const title = card.get('title');
    const icon = card.get('icon');
    const system = card.get('system');
    const proof = card.get('proof');
    const tags = card.get('tags');
    if (
        !textOf(title) ||
        !textOf(icon) ||
        (system !== 'linux' && system !== 'macos') ||
        (proof !== 'preview' && proof !== 'proven') ||
        !tagsOf(tags)
    ) {
        throw new TypeError('a job needs a title, an icon, a system, a proof status and tags');
    }
    const accounts = accountsOf(card.get('accounts'));
    return {
        listed: { title, icon, system, proof, tags, sector: tags[0], accounts },
        start: startOf(card.get('start'), accounts),
        skills: shownBy(card.get('skills')),
    };
}
