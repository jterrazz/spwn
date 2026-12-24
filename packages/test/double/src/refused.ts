// value: the refusals no proof has looked at yet: each fails its test at the end, unless the proof read it.

const unobserved = new Set<Error>();

// value: a run an emulated system refused: no double answers it, no scenario covers it, or no real run attested it and no line
// declares it. It fails the proof that made it, even when the code under proof caught it.

export class RefusedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RefusedError';
        unobserved.add(this);
    }
}

// value: a refusal's words, read by a proof, which so takes it as seen.

export function messageOf(error: unknown): string {
    if (error instanceof Error) {
        unobserved.delete(error);
        return error.message;
    }
    return 'a refusal with no message';
}

export function unread(): string[] {
    const left = [...unobserved].map((error) => error.message);
    unobserved.clear();
    return left;
}

// value: the attestation a system's answers are held to: the scenarios each system's attested cases ran, and the lines
// of `unattested.txt` and of `shaped.txt`.

export interface Held {
    readonly scenarios: Readonly<Record<string, readonly string[]>>;
    readonly listed: readonly string[];
}
