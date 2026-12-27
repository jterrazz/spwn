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

// value: the id of the machine a grant names: a grant is of a creation, `<id>@<when it was made>`, and one a build
// before this one wrote is the bare id, which no creation equals, so it reaches no machine.
export function grantee(grant: string): string {
    const at = grant.indexOf('@');
    return at === -1 ? grant : grant.slice(0, at);
}

// value: an approval as the book keeps it: the creation it is of, and that its owner was told the value goes there. An
// approval recorded while no build handed a value is the creation alone, equals none of these, and hands nothing.
const handed = '+value';

export function approval(creation: string): string {
    return `${creation}${handed}`;
}

export function creationIn(grant: string): string | undefined {
    return grant.endsWith(handed) ? grant.slice(0, -handed.length) : undefined;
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

    // invariant: a grant names a secret the vault keeps and one creation of a machine of this Mac, once; it takes the
    // place of a grant an earlier machine of that id left; the grants are kept sorted.
    grant(secret: string, creation: string): Book {
        const machine = grantee(creation);
        return this.#change(secret, (entry) => {
            if (entry.granted.includes(approval(creation))) {
                throw alreadyGranted.of(`${secret} to ${machine}`);
            }
            const others = entry.granted.filter((one) => grantee(one) !== machine);
            return { ...entry, granted: [...others, approval(creation)].toSorted(byBytes) };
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

    // value: the creations a secret may have been handed to, of the machine named or of every one.
    creations(secret: string, machine?: string): readonly string[] {
        return (this.find(secret)?.granted ?? [])
            .map(creationIn)
            .filter((one) => one !== undefined)
            .filter((one) => machine === undefined || grantee(one) === machine);
    }

    // invariant: a secret reaches a creation of a machine only while the book grants it that very one.
    grantedTo(creation: string): readonly string[] {
        return this.secrets
            .filter((entry) => entry.granted.includes(approval(creation)))
            .map((entry) => entry.name);
    }

    // value: whether any secret is granted to a machine of that id, whichever creation.
    names(machine: string): boolean {
        return this.secrets.some((entry) => this.creations(entry.name, machine).length > 0);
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
