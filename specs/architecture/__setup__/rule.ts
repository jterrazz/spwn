import type { Tree } from './tree.ts';

// value: one border of the tree: its id, the letter of its family then its number, as the oracle numbers it; its name
// in plain words; what it protects; and the check that says one line per crossing, nothing for a tree that keeps it.
export type Rule = {
    readonly check: (tree: Tree) => readonly string[];
    readonly id: string;
    readonly name: string;
    readonly protects: string;
};
