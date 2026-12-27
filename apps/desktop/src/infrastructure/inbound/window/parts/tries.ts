import { createContext } from 'react';

// value: a try to reach a Mac that is away: running, or when it last failed, and whether that Mac gave
// value: no answer.
export type Tried = {
    readonly failed?: number;
    readonly trying: boolean;
    readonly unanswered?: true;
};

export type Tries = Readonly<Record<string, Tried>>;

// value: the tries of this window by device, whichever button began them.
export const TriesGiven = createContext<Tries>({});
