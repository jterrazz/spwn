// value: a run a fake system refused: no model answers it, no claim covers it, or no real run attested it and no line
// declares it. It fails the proof that made it.

export class RefusedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RefusedError';
    }
}

export function messageOf(error: unknown): string {
    return error instanceof Error ? error.message : 'a refusal with no message';
}

// value: the attestation a system's answers are held to: the claims each system's attested cases ran, and the lines
// of `unattested.txt`.

export interface Held {
    readonly claims: Readonly<Record<string, readonly string[]>>;
    readonly listed: readonly string[];
}
