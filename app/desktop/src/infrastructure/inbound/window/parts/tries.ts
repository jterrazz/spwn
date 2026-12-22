import { createContext } from 'react';

// value: a try to reach a Mac that is away: running, or when it last failed, with what the engine advises when that
// value: Mac gave no answer.
export type Tried = {
    readonly advice?: string;
    readonly failed?: number;
    readonly trying: boolean;
};

export type Tries = Readonly<Record<string, Tried>>;

// value: the tries of this window by device, whichever button began them.
export const TriesGiven = createContext<Tries>({});
