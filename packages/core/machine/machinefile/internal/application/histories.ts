import type { History } from '../../../../extension/concepts.ts';
import { applies, follows } from '../../contract/documents.ts';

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
];
