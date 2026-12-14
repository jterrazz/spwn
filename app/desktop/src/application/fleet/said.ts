// value: the narrow no-break space between a number and its unit.
export const NB = ' ';

export function plural(count: number, word: string, many?: string): string {
    return `${count} ${count === 1 ? word : (many ?? `${word}s`)}`;
}

const pad = (value: number): string => String(value).padStart(2, '0');

export function hm(at: number): string {
    const date = new Date(at);
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function day(at: number): string {
    return new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'short' });
}

// invariant: a number is said with no trailing ".0", a unit after a narrow no-break space, and terabytes past 999 GB.
const num = (value: number): string => String(Number(value.toFixed(1)));

export function gb(value: number): string {
    return value > 999 ? `${num(value / 1000)}${NB}TB` : `${num(value)}${NB}GB`;
}

// value: how long an act took, as its live line says it: tenths of a second under 10 s, then seconds, then minutes.
export function dur(ms: number): string {
    if (ms < 10_000) {
        return `${num(Math.round(ms / 100) / 10)}${NB}s`;
    }
    if (ms < 60_000) {
        return `${Math.round(ms / 1000)}${NB}s`;
    }
    return `${Math.floor(ms / 60_000)}${NB}min ${Math.round((ms % 60_000) / 1000)}${NB}s`;
}

// value: how long an operation has run, on the engine's clock, in mono.
export function elapsed(ms: number): string {
    if (ms < 60_000) {
        return `${Math.floor(ms / 1000)}${NB}s`;
    }
    return `${Math.floor(ms / 60_000)}${NB}min ${pad(Math.floor((ms % 60_000) / 1000))}${NB}s`;
}
