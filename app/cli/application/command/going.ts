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

// value: the command a person typed, up to its first option and no longer than its noun, its verb and what it is about.
function commandOf(words: readonly string[], meta: Meta): string {
    const option = words.findIndex((word) => word.startsWith('-'));
    const typed = words.slice(0, option === -1 ? 3 : Math.min(option, 3));
    return typed.length === 0 ? meta.name.replace('.', ' ') : typed.map(kept).join(' ');
}

// value: a sentence with the command it is about in its slot.
export function about(message: Message, words: readonly string[], meta: Meta): Message {
    return { ...message, says: message.says.replaceAll('{command}', () => commandOf(words, meta)) };
}
