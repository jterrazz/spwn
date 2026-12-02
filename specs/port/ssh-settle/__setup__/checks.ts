// value: one thing the harness asked and what it saw: `ok` is whether what it saw is what the finding says it must be,
// an expected failure of ssh2 on Bun included, so a harness run is green only while every finding still holds.
export interface Check {
    readonly detail: string;
    readonly name: string;
    readonly ok: boolean;
}

export const check = (name: string, ok: boolean, detail: string): Check => ({
    detail,
    name,
    ok,
});

export const messageOf = (error: unknown): string =>
    error instanceof Error ? error.message : String(error);

// value: ssh2 on Bun saying it has not the algorithm it was asked to offer, the one error a peer counts as `unoffered`.
export const unsupported = (error: unknown): boolean =>
    messageOf(error).includes('Unsupported algorithm');

export const reasonOf = (error: unknown): number =>
    error instanceof Error && 'reason' in error && typeof error.reason === 'number'
        ? error.reason
        : -1;

export const lines = (checks: readonly Check[]): string[] =>
    checks.map((each) => `${each.ok ? 'ok  ' : 'FAIL'} ${each.name}: ${each.detail}`);

export const failures = (checks: readonly Check[]): Check[] => checks.filter((each) => !each.ok);
