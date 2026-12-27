import { noMachine } from '@spwn/core/machine/machine/contract/modes';

import type { Identified } from '../../spelled.ts';
import { leaked } from './specimens.ts';

// value: a fleet of two machines, one known by its id and by its name.
export const boxed: Readonly<Record<string, string>> = {
    'Dev Box': 'dev-1',
    'dev-1': 'dev-1',
    other: 'other',
};

// value: a fleet that knows the words given, each naming one id, as it says them at the moment it is asked.
export function fleetOf(known: Readonly<Record<string, string>>): Identified {
    return async (_context, word) => {
        await Promise.resolve();
        const id = known[word];
        if (id === undefined) {
            throw noMachine.of(word);
        }
        return id;
    };
}

// value: a fleet that names dev-1 alone, and fails for any other word.
export const unread: Identified = async (_context, word) => {
    await Promise.resolve();
    if (word !== 'dev-1') {
        throw leaked.of(word);
    }
    return word;
};
