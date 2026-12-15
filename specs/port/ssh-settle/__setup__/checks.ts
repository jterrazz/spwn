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
