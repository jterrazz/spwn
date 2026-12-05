import { refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import {
    Document,
    label,
    list as listOf,
    object,
    pattern,
    required,
    string,
} from '../../../kernel/schema/schema.ts';

const roleType = string(pattern('^(host|guest)$', 'host or guest'));

// value: what a machine said it is when the engine last read it, one row per machine (plan amendment 159).
export const factsDocument = new Document({
    address: 'core/engine/engine/README.md',
    kind: 'facts',
    root: object('the facts of a machine', 'What a machine said it is when the engine last read it.', {
        role: required(roleType, 'the Mac the engine runs on, or a machine it runs', label),
        system: required(string(), 'the kernel it runs, `linux` or `macos`', label),
        distro: required(string(), 'the distribution it says it is; empty when it says none', label),
        like: required(listOf(string()), 'the distributions it says it is like, in its order', label),
        version: required(string(), 'the version it says it is', label),
        arch: required(string(), 'its architecture', label),
    }),
});

// invariant: a call of an extension named for a machine it does not apply to is refused before its handler runs.
export const notHere = new Mode({
    code: 'engine.not-here',
    repair: 'ask it of a machine it is for: the machine lists it in its navigation',
    type: refused,
    when: 'the extension is not for this machine: none of its adapters is placed where the machine is',
});
