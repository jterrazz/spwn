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
