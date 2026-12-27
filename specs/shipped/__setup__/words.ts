import { channelOf, channels } from '../../../packages/core/kernel/program/channels.ts';

// value: the line a recipe of the Makefile evaluates the words of a channel by, before it builds or signs a native part.
export function named(channel: string): string {
    return `words=$(bun specs/shipped/__setup__/words.ts ${channel}) && eval "$words"`;
}

// value: the variables a build of the native parts is handed, each drawn from one channel of the table: the channel, its
// app, its id and its leaf, which the Rust of the door and of the desktop take by `env!`, so a build handed none
// fails; and the part of Tauri's configuration that names the bundle, which `tauri-codegen` merges from TAURI_CONFIG.
export function wordsOf(word: string | undefined): Readonly<Record<string, string>> {
    if (word === undefined) {
        throw new Error('a build of the native parts is given its channel, release or next');
    }
    const channel = channelOf(word);
    const { app, id, leaf } = channels[channel];
    return {
        SPWN_APP: app,
        SPWN_CHANNEL: channel,
        SPWN_ID: id,
        SPWN_LEAF: leaf,
        TAURI_CONFIG: JSON.stringify({ identifier: id, mainBinaryName: leaf, productName: app }),
    };
}

// invariant: the words are said as lines a shell evaluates, each value whole between single quotes, which no word of
// the table holds.
export function said(words: Readonly<Record<string, string>>): string {
    const names = Object.keys(words);
    const values = names.map((name) => {
        const value = words[name] ?? '';
        if (value.includes("'")) {
            throw new Error(`the word ${name} holds a quote, which no shell line can carry whole`);
        }
        return `${name}='${value}'`;
    });
    return `${values.join('\n')}\nexport ${names.join(' ')}\n`;
}

if (import.meta.main) {
    try {
        process.stdout.write(said(wordsOf(process.argv[2])));
    } catch (error) {
        process.stderr.write(
            `refused: ${error instanceof Error ? error.message : String(error)}\n`,
        );
        process.exitCode = 2;
    }
}
