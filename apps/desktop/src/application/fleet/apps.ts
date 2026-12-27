import type { LibraryEntry } from './model.ts';

// value: what a person did by hand to a thing the app's plugin placed: `gone` or `changed`, why it is said, and what
// value: brings the plugin's own back, in the engine's words.
export type Handmade = {
    readonly fix: string;
    readonly state: 'changed' | 'gone';
    readonly why: string;
};

// value: an app a Machinefile names, as the engine read it on one machine: `present`; `absent`, `outdated` or
// value: `changed`, which differ; `unknown`, which was not read. The rest is its detail, as far as the engine says it.
export type App = {
    readonly fix?: string;
    readonly handmade?: Handmade;
    readonly manager?: string;
    readonly package?: string;
    readonly plugin: string;
    readonly state: 'absent' | 'changed' | 'outdated' | 'present' | 'unknown';
};

// value: the one row an engine gives when it could read no app of a machine.
const EVERY = 'plugins';

const capital = (word: string): string => `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

// value: a plugin by its title in the Library. A program with none keeps its own spelling.
export function appNamed(plugin: string, library: readonly LibraryEntry[]): string {
    if (plugin === EVERY) {
        return 'Its apps';
    }
    const short = plugin.replace('@spwn/', '');
    const title = library.find(
        ({ kind, name }) => kind === 'plugin' && name.replace('@spwn/', '') === short,
    )?.title;
    return title ?? (short.includes('-') ? capital(short.replaceAll('-', ' ')) : short);
}
