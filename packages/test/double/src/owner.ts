// value: who owns a path: the machine's user, whose name no case says, or an account the state names.

export class Owner {
    readonly #account: string;
    readonly #user: boolean;

    constructor(name: string, user: boolean) {
        this.#account = name;
        this.#user = user;
    }

    account(): readonly [string, boolean] {
        return [this.#account, !this.#user];
    }

    toString(): string {
        return this.#user ? "the machine's user" : this.#account;
    }
}

// value: the owner of every path the state names no owner of.

export const machineUser = new Owner('', true);

export function account(name: string): Owner {
    return new Owner(name, false);
}
