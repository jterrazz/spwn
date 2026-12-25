import type { Meta } from '@spwn/core/kernel/call/call';
import { kept } from '@spwn/core/kernel/secret/screen';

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
    if (lined && !unanswering.has(meta.name)) {
        return 'goes-on-journal';
    }
    return meta.name === 'machines.start' ? 'goes-on-machine' : 'goes-on';
}

// value: the words a shell reads as they are, with no quote around them.
const plain = /^[\w@%+:,./-][\w@%+=:,./~-]*$/u;

// invariant: a command said again is the one that was typed, every word of it, quoted where a shell would read it
// otherwise, so it runs as it is. A word that holds a secret is said with the secret hidden.
function commandOf(words: readonly string[], meta: Meta): string {
    const typed = words.map((word) => {
        const shown = kept(word);
        return shown !== word || plain.test(word)
            ? shown
            : `'${word.replaceAll("'", String.raw`'\''`)}'`;
    });
    return typed.length === 0 ? meta.name.replace('.', ' ') : kept(typed.join(' '));
}

// value: a sentence with the command it is about in its slot.
export function about(message: Message, words: readonly string[], meta: Meta): Message {
    return { ...message, says: message.says.replaceAll('{command}', () => commandOf(words, meta)) };
}
