// value: the machine one terminal chose with `use`, the one it used before, and since when, each left out when empty;
// a terminal keeps it in a file of its own below the folder of Spwn's state.
export type Choice = {
    readonly before?: string;
    readonly machine?: string;
    readonly since?: string;
};

// value: the folder of the choices below the folder of Spwn's state, and the file beside them that keeps the renames
// a choice could not follow, each old name by its newest.
export const useFolder = 'use';
export const renames = 'renamed.json';
