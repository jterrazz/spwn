import { review } from './hypervisor.ts';

// value: a failure that left the guest a clone made for an image: why the clone did not end, and the identity the guest
// was given, empty where it bears none.
export class LeftError extends Error {
    readonly identity: string;

    constructor(name: string, { cause, identity }: { cause: unknown; identity: string }) {
        super(review(name, cause).message, { cause });
        this.name = 'LeftError';
        this.identity = identity;
    }
}

// value: the guest a failure says it left, looked for down its causes, none when it left none.
export function leftIn(error: unknown): LeftError | undefined {
    let one = error;
    while (one instanceof Error) {
        if (one instanceof LeftError) {
            return one;
        }
        one = one.cause;
    }
    return undefined;
}
