// value: the moment every fake clock of the proofs reads, in UTC.
export const now = new Date(Date.UTC(2026, 10, 30, 6, 0, 0));

export const clock = { now: (): Date => now };
