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
const wordType = string();
const wordsType = listOf(wordType);

const roleField = required(roleType, 'the Mac the engine runs on, or a machine it runs', label);
const systemField = required(wordType, 'the kernel it runs, `linux` or `macos`', label);
const distroField = required(
    wordType,
    'the distribution it says it is; empty when it says none',
    label,
);
const likeField = required(wordsType, 'the distributions it says it is like, in its order', label);
const versionField = required(wordType, 'the version it says it is', label);
const archField = required(wordType, 'its architecture', label);

// value: what a machine said it is when the engine last read it, one row per machine (plan amendment 159).
export const factsDocument = new Document({
    address: 'core/engine/engine/README.md',
    kind: 'facts',
    root: object(
        'the facts of a machine',
        'What a machine said it is when the engine last read it.',
        {
            role: roleField,
            system: systemField,
            distro: distroField,
            like: likeField,
            version: versionField,
            arch: archField,
        },
    ),
});

// invariant: a call of an extension named for a machine it does not apply to is refused before its handler runs.
export const notHere = new Mode({
    code: 'engine.not-here',
    repair: 'ask it of a machine it is for: the machine lists it in its navigation',
    type: refused,
    when: 'the extension is not for this machine: none of its adapters is placed where the machine is',
});
