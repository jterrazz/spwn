import { RefusedError } from '../refused.ts';

// invariant: a refusal of the file system is the name of the system's error, thrown by the verb and answered by the
// kernel as that system numbers it.
export class RefusalError extends Error {
    readonly errno: string;

    constructor(errno: string) {
        super(errno);
        this.name = 'RefusalError';
        this.errno = errno;
    }
}

export function refuse(errno: string): never {
    throw new RefusalError(errno);
}

// invariant: an input no kernel case has shown a real kernel the answer to is refused with its sentence, never answered
// by guess; a later lot lifts the refusal by adding the case that proves the answer.
export function unproven(what: string): never {
    throw new RefusedError(`nobody has proven what a kernel answers to ${what}: add a kernel case`);
}
