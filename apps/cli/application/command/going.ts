import type { Meta } from '@spwn/core/kernel/call/call';
import { spelledOf } from '@spwn/core/kernel/call/spelled';
import { shownUserless } from '@spwn/core/kernel/secret/address';
import { kept } from '@spwn/core/kernel/secret/screen';
import { marker } from '@spwn/core/kernel/secret/value';

import type { Message } from '../gateway/output.ts';

// value: the acts that close the engine or erase its journal, which then answers nothing of them.
const unanswering = new Set(['engine.quit', 'engine.uninstall', 'memory.reset']);

// value: the calls that ask the engine only where a machine is: nothing of them runs there.
const elsewhere = new Set(['machines.exec', 'machines.ssh']);

// value: the id of the sentence of an act that goes on, by where a person sees it: in the journal, which keeps its line
// once it has ended, in the list of machines for one that starts, and nowhere for any other; none for a call the engine runs nothing of.
export function goingOn(meta: Meta, lined: boolean): string {
    if (elsewhere.has(meta.name)) {
        return '';
    }
    if (meta.name === 'machines.start') {
        return 'goes-on-machine';
    }
    return lined && !unanswering.has(meta.name) ? 'goes-on-journal' : 'goes-on';
}

// value: the words a shell reads as they are, with no quote around them; a `~` after `=` or `:` is a home to one.
const plain = /^[\w@%+:,./-][\w@%+=:,./-]*$/u;

// value: a letter that moves a terminal or that nobody sees.
const unseen = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

// value: a letter as `$'…'` writes it, by its bytes, which every shell of this Mac reads back.
function written(letter: string): string {
    if (unseen.test(letter)) {
        return [...new TextEncoder().encode(letter)]
            .map((byte) => String.raw`\x${byte.toString(16).padStart(2, '0')}`)
            .join('');
    }
    return letter === '\\' || letter === "'" ? `\\${letter}` : letter;
}

function quoted(word: string): string {
    return unseen.test(word)
        ? `$'${Array.from(word, written).join('')}'`
        : `'${word.replaceAll("'", String.raw`'\''`)}'`;
}

// value: a value beside the name it is given to, with the name alone when a value there, read as one word, is a secret.
function named(name: string, value: string): string | undefined {
    const whole = `${name}${value.replaceAll(/["'\s]/gu, 'x')}`;
    return value !== '' && kept(whole) === `${name}${marker}` ? marker : undefined;
}

// value: a word with the secret it holds hidden, by its own shape, by the option before it or by its own name.
function screened(word: string, before: string): string {
    const at = word.indexOf('=') + 1;
    const [name, value] = [word.slice(0, at), word.slice(at)];
    const hidden = at === 0 ? undefined : named(name, value);
    const beside = before.startsWith('-') ? named(`${before} `, word) : undefined;
    return beside ?? (hidden === undefined ? shownUserless(kept(word)) : `${name}${hidden}`);
}

// invariant: a command said again is the one that was typed, every word of it, quoted where a shell would read it
// otherwise, so it runs as it is, and no word of it moves the terminal. A secret is hidden in the word as it was typed,
// before any quote is put around it.
function commandOf(words: readonly string[], meta: Meta): string {
    const typed = words.map((word, at) => {
        const shown = screened(word, words[at - 1] ?? '');
        const hides = shown !== word && !unseen.test(shown);
        return hides || plain.test(shown) ? shown : quoted(shown);
    });
    return typed.length === 0 ? spelledOf(meta.name) : kept(typed.join(' '));
}

// value: a sentence with the command it is about in its slot.
export function about(message: Message, words: readonly string[], meta: Meta): Message {
    return { ...message, says: message.says.replaceAll('{command}', () => commandOf(words, meta)) };
}
