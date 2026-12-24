import type { Files } from '../../__setup__/files.ts';

// value: the list of the story files that pass.
const passing = 'specs/stories/passing.txt';

export function lines(text: string): readonly string[] {
    return text.split('\n').filter((line) => line.trim() !== '');
}

// value: a floor: a count that only rises, named for what it counts.
export type Floor = { readonly count: number; readonly direction: 'floor'; readonly name: string };

// invariant: the list of the story files that pass is always in the tree: one gone is refused, never read as no floor.
export function storyFloor(files: Files): Floor {
    const text = files.read(passing);
    if (text === undefined) {
        throw new Error(`${passing} is not in the tree, and it is what no story is lost from`);
    }
    return { count: lines(text).length, direction: 'floor', name: passing };
}
