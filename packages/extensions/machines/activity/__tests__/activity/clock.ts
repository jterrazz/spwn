const noon = Date.UTC(2026, 10, 29, 12, 0, 0);

// value: a moment of the proofs, that many seconds after noon on the day the clock is held at.
export function at(second: number): Date {
    return new Date(noon + second * 1000);
}

// value: what a sample of that moment says of when it was taken.
export function stamp(second: number): string {
    return at(second).toISOString().replace('.000Z', 'Z');
}

export async function failure(act: () => Promise<unknown>): Promise<string> {
    try {
        await act();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}
