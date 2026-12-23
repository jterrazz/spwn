import type { Step } from '../../../../kernel/step/step.ts';

// value: what an install is known by here: its manager, the names it asks it for, and the managers it brings itself.
export type Asked = {
    readonly manages: readonly string[];
    readonly names: readonly string[];
    readonly way: string;
};

// value: how what follows an install stands: not there (`lacks`), not there and its tool neither (`soon`), begun by Spwn
// and never ended (`cut`), as Spwn placed it (`placed`), so but with the program gone that takes it back (`lone`),
// another's (`other`), another's that cannot answer (`mute`), or placed whole by Spwn and set aside by the person since
// (`unset`), or so with nothing that says who left it without a default (`untold`); empty when the machine does not say.
export type State =
    | ''
    | 'cut'
    | 'lacks'
    | 'lone'
    | 'mute'
    | 'other'
    | 'placed'
    | 'soon'
    | 'unset'
    | 'untold';

// value: what a tool of a Linux needs beside its package to answer by its name: whose install it follows, the words
// that say how it stands, which change nothing, the step that puts it there, the one that takes back what that step
// put and nothing else, and what is said of one that is not as Spwn placed it, met by an install (`met`) or left by a
// removal (`stays`), none where there is nothing to say.
export type Follow = {
    readonly asks: readonly string[];
    readonly back: (plugin: string) => Step;
    readonly gives: (asked: Asked) => boolean;
    readonly met: (plugin: string, state: State) => string | undefined;
    readonly put: (plugin: string) => Step;
    readonly stays: (plugin: string, state: State) => string | undefined;
};

const states: readonly State[] = [
    'cut',
    'lacks',
    'lone',
    'mute',
    'other',
    'placed',
    'soon',
    'unset',
    'untold',
];

export function stateOf(output: string): State {
    return states.find((one) => one === output.trim()) ?? '';
}

// value: what is said of a command whose name another file has already.
export function takenBy(plugin: string, name: string): string {
    return `${plugin}: ~/.local/bin/${name} is already another file, which Spwn leaves: the tool installs, and typing ${name} there runs that file`;
}

// value: what is said of a file a removal leaves in the folder of the links.
export function leftThere(plugin: string, name: string): string {
    return `${plugin}: ~/.local/bin/${name} is not as Spwn placed it, so it stays`;
}
