import type { History } from '../../../../extension/concepts.ts';
import { applies, follows, nights, shares } from '../../contract/documents.ts';

// value: what the brick keeps of a machine, each history its last document alone.
export const histories: readonly History[] = [
    {
        name: follows,
        description:
            'The Machinefile a machine follows, by its path, the last one it was made to follow.',
        keeps: 1,
    },
    {
        name: applies,
        description:
            'What an apply of a Machinefile last brought under each key, the bound of a removal.',
        keeps: 1,
    },
    {
        name: shares,
        description:
            'The shared sources the night may apply on a machine, each with where it came from, by the file it follows.',
        keeps: 1,
    },
    {
        name: nights,
        description:
            'The last night the nightly update of a followed Machinefile took, and the hour it was set to then.',
        keeps: 1,
    },
];
