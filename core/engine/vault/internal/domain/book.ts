import { byBytes } from '../../../../kernel/call/json.ts';
import {
    alreadyGranted,
    badKind,
    badName,
    duplicate,
    notGranted,
    unknown,
} from '../../contract/modes.ts';
import type { BookDocument, Entry } from '../../contract/vault.ts';

const name = /^[a-z][a-z0-9-]{0,62}$/u;

// value: the kinds a secret may be, and the one a secret is when none is said.
const kinds: ReadonlySet<string> = new Set(['password', 'token', 'key']);
export const defaultKind = 'token';

export function validName(secret: string): boolean {
    return name.test(secret);
}

export function named(secret: string): void {
    if (!validName(secret)) {
        throw badName.of(secret);
    }
}

export function kind(said: string): string {
    if (said === '') {
        return defaultKind;
    }
    if (kinds.has(said)) {
        return said;
    }
    throw badKind.of(said);
}

// value: the item of the keychain a secret's value is kept under: the vault's own name for it, never another tool's.
export function item(secret: string): string {
    return `vault.${secret}`;
}

// value: the name a value is held under once opened, which it prints as in place of what it holds.
export function held(secret: string): string {
    return `vault:${secret}`;
}

// value: the public machine id of a bare or creation-scoped grant.
export function grantee(binding: string): string {
    const at = binding.indexOf('@');
    return at === -1 ? binding : binding.slice(0, at);
}

export class Book {
    readonly secrets: readonly Entry[];

    constructor(secrets: readonly Entry[] = []) {
        this.secrets = secrets;
    }

    document(): BookDocument {
        return {
            secrets: this.secrets.map((entry) => ({
                name: entry.name,
                kind: entry.kind,
                added: entry.added,
                granted: [...entry.granted],
            })),
        };
    }

    find(secret: string): Entry | undefined {
        return this.secrets.find((entry) => entry.name === secret);
    }

    // value: whether the book keeps a secret of that name.
    holds(secret: string): boolean {
        return this.secrets.some((entry) => entry.name === secret);
    }

    keep(entry: Entry): Book {
        if (this.holds(entry.name)) {
            throw duplicate.of(entry.name);
        }
        return new Book([...this.secrets, { ...entry, granted: [] }]);
    }

    remove(secret: string): readonly [Book, Entry] {
        const entry = this.find(secret);
        if (entry === undefined) {
            throw unknown.of(secret);
        }
        return [new Book(this.secrets.filter((one) => one.name !== secret)), entry];
    }

    // invariant: a grant names a secret the vault keeps and a machine of this Mac, once; the machines are kept sorted.
    grant(secret: string, machine: string, binding = machine): Book {
        return this.#change(secret, (entry) => {
            if (entry.granted.some((one) => grantee(one) === machine)) {
                throw alreadyGranted.of(`${secret} to ${machine}`);
            }
            return { ...entry, granted: [...entry.granted, binding].toSorted(byBytes) };
        });
    }

    revoke(secret: string, machine: string): Book {
        return this.#change(secret, (entry) => {
            if (!entry.granted.some((one) => grantee(one) === machine)) {
                throw notGranted.of(`${secret} to ${machine}`);
            }
            return { ...entry, granted: entry.granted.filter((one) => grantee(one) !== machine) };
        });
    }

    // invariant: a secret reaches a machine only while the book grants it there.
    grants(secret: string, machine: string): void {
        const entry = this.find(secret);
        if (entry === undefined) {
            throw unknown.of(secret);
        }
        if (!entry.granted.includes(machine)) {
            throw notGranted.of(`${secret} to ${machine}`);
        }
    }

    #change(secret: string, edit: (entry: Entry) => Entry): Book {
        const at = this.secrets.findIndex((entry) => entry.name === secret);
        const found = this.secrets[at];
        if (found === undefined) {
            throw unknown.of(secret);
        }
        return new Book(this.secrets.with(at, edit(found)));
    }
}

export function fromDocument(document: BookDocument): Book {
    return new Book([...document.secrets]);
}
