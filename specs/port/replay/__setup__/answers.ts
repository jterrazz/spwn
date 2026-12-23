// value: what two engines never share, said once: the process each runs as and the moment it started, which
// `engine.status` answers, and the process `engine.restart` answers; each is written as the recording of the oracle
// writes it, with no process of its own.
export const unshared: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
    'engine.restart': { pid: 0 },
    'engine.status': { pid: 0, since: '0001-01-01T00:00:00Z' },
};

export function document(text: string): unknown {
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

export function field(of: unknown, name: string): unknown {
    return typeof of === 'object' && of !== null ? Reflect.get(of, name) : undefined;
}

// value: the call a line asks, or the empty name for a line that is no call.
export function called(line: string): string {
    const name = field(document(line), 'call');
    return typeof name === 'string' ? name : '';
}

// value: the shape each field two engines never share must have before it is set aside: a process is a positive
// integer, a moment is RFC 3339 to the second.
export const shapes: Readonly<Record<string, (value: unknown) => boolean>> = {
    pid: (value) => Number.isSafeInteger(value) && Number(value) > 0,
    since: (value) =>
        typeof value === 'string' &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/u.test(value) &&
        !Number.isNaN(Date.parse(value)),
};

// invariant: the lines an act that lasts tells of its operation before its answer, each a document holding the key
// `operation`, are dropped here alone; every `each`, `answer` and `failure` is still compared (JUDGEMENT-2026-12-05 section 1.5).
export function withoutOperations(told: string): string {
    return told
        .split('\n')
        .filter((one) => field(document(one), 'operation') === undefined)
        .join('\n');
}

// value: an answer with each command it shows bare, as most of the oracle's are.
export function bare(told: string): string {
    return told.replaceAll(/`spwn(?:-next)? (?=[a-z])/gu, '`');
}

// value: the two answers a row of `differences.json` writes for a line: the oracle's and the port's, each exactly as
// told, the end of its line left out.
export type Told = { readonly now: string; readonly oracle: string };
