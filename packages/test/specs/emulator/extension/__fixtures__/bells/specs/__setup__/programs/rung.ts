import { defineState } from '@spwn/test/double';

export interface Rung {
    readonly bells: readonly string[];
}

export const rung = defineState({
    description:
        'The bells rung on a machine, in the order they rang: a state of state the extension owns, named by its folder.',
    initial: (): Rung => ({ bells: [] }),
    name: 'bells/rung',
    validate: (given: unknown): Rung | undefined =>
        typeof given === 'object' &&
        given !== null &&
        'bells' in given &&
        Array.isArray(given.bells) &&
        given.bells.every((bell: unknown) => typeof bell === 'string')
            ? { bells: given.bells.map(String) }
            : undefined,
});
