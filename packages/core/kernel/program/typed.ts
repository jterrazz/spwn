import { baked, channels } from './channels.ts';

const running = channels[baked].leaf;

function folderOf(leaf: string): string {
    return `~/.local/state/${leaf}/`;
}

// value: the folder of the program's state as a declared sentence shows it, which `typed` fills with the one of the
// program that is running.
export const folder: string = folderOf(channels.release.leaf);

// value: a sentence the program writes itself, with each command it shows, and the folder of its state, under the name
// this program answers to. A contract writes `spwn <command>` whatever the build, and the place that says the sentence
// fills it here, so a person copies it as it is shown. A text already filled is left as it is. What a person or another
// program wrote is never passed here.
export function typed(text: string, name: string = running): string {
    return name === '' || name === channels.release.leaf
        ? text
        : text
              .replaceAll(/(?<before>^|[\s`"'(])spwn (?=[a-z])/gu, `$<before>${name} `)
              .replaceAll(folder, folderOf(name));
}
