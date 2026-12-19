// value: what a mark or a notice means: the verdict of who gave the document on what it says.
export type Tone = 'bad' | 'busy' | 'new' | 'ok' | 'plain' | 'warn';

// value: the units a number is given in: a share of a hundred, a size, a rate, a time, or a count of things.
export type Unit =
    | 'B'
    | 'cores'
    | 'count'
    | 'days'
    | 'GB'
    | 'h'
    | 'KB'
    | 'MB'
    | 'MB/s'
    | 'min'
    | 'ms'
    | 'percent'
    | 's'
    | 'TB';

export const tones: readonly Tone[] = ['bad', 'busy', 'new', 'ok', 'plain', 'warn'];

export const units: readonly Unit[] = [
    'B',
    'cores',
    'count',
    'days',
    'GB',
    'h',
    'KB',
    'MB',
    'MB/s',
    'min',
    'ms',
    'percent',
    's',
    'TB',
];

export const weights: readonly string[] = ['danger', 'plain', 'primary'];

export const asked: readonly string[] = ['none', 'yes', 'name'];

export const changes: readonly string[] = ['added', 'changed', 'plain'];

// value: how many next steps a page offers at most, as the actions of its head: two at most.
export const mostSteps = 2;
