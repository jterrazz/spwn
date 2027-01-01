import { proof, walk, zoneScripts } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';

// value: the one file of the program that names the root guard, and the wire the engine writes to the child of a plan.
const steps = 'packages/core/engine/system/internal/application/root/steps.ts';
const wire = 'packages/core/engine/system/internal/application/root/wire.ts';
const guardName = 'spwn-supervise';

// value: the fields each type of the wire to the child holds, a closed list: a path for the guard has no field.
// `input` is bytes and nothing else: at most 256 KiB, in base64, since the text of a script that runs as root crosses
// here; handed to the step's standard input alone, never to its arguments, its environment, a log, the journal, an
// answer or a refusal; no program, path or option is resolved from it. The proof of the child's input holds each,
// beside the ones of the child.
const carries: Readonly<Record<string, readonly string[]>> = {
    Request: ['askpass', 'input', 'run', 'steps'],
    Step: ['does', 'input', 'run'],
};

const named = `the guard is named by ${steps} alone`;
const carried =
    'the wire to the child of a plan carries no path of the guard: the child resolves the guard from its own program';

// value: the fields a type of the file declares, none when it declares no such type.
function fieldsOf(text: string, type: string): readonly string[] | undefined {
    const body = new RegExp(`\\btype ${type} = \\{(?<body>[^}]*)\\}`, 'u').exec(text)?.groups?.body;
    return body === undefined
        ? undefined
        : [...body.matchAll(/\breadonly (?<field>\w+)\??:/gu)].map(
              (field) => field.groups?.field ?? '',
          );
}

function wireSays(tree: Tree): readonly string[] {
    const text = tree.files.read(wire) ?? '';
    return Object.entries(carries).flatMap(([type, kept]) => {
        const fields = fieldsOf(text, type);
        if (fields === undefined) {
            return [`${wire}: ${type} is not declared: ${carried}`];
        }
        return fields
            .filter((field) => !kept.includes(field))
            .map((field) => `${wire}: ${type} carries ${field}: ${carried}`);
    });
}

// invariant: the root guard is named by one file of the program, the steps of the root child, which resolves it in the
// folder of its own program; and the wire the engine writes to that child has no field a path of the guard could ride,
// the input of a step among them, bytes no path is read from: so no engine, extension or plugin can hand root another
// guard (the design's structural rule).
export const guardNamed: Rule = {
    check(tree) {
        const naming = zoneScripts(tree)
            .filter((file) => file !== steps && !proof(tree, file))
            .filter((file) => (tree.files.read(file) ?? '').includes(guardName))
            .map((file) => `${file}: names ${guardName}: ${named}`);
        return [...naming, ...wireSays(tree)];
    },
    id: 'I-35',
    name: 'the root guard is named once and never carried',
    protects:
        'every confirmed step runs as root under the guard the child of a plan resolves beside its own program, never one an engine, an extension or a plugin names',
};

// value: the crate of the door, and the most lines of Rust it holds outside its tests and its proofs: the addon, its
// keychain over the Security framework, the Secure Enclave's key with the owner's sheet, the marks a file carries, read
// and put on its copy, and the root guard, at their measured size and a small margin.
const crate = 'packages/native/door';
const budget = 2676;
const aside = new Set(['target', 'tests']);

function counted(path: string): boolean {
    return path.endsWith('.rs') && !path.endsWith('_test.rs');
}

function lines(text: string): number {
    return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

function rustOf(tree: Tree): readonly string[] {
    return tree.files.list(crate).flatMap((entry) => {
        const path = `${crate}/${entry.name}`;
        if (entry.folder) {
            return aside.has(entry.name) ? [] : walk(tree, path, counted);
        }
        return counted(path) ? [path] : [];
    });
}

// invariant: the door stays a small crate: what it would grow by is seen and decided, never added by a lot alone.
export const doorBudget: Rule = {
    check(tree) {
        const held = rustOf(tree).reduce(
            (sum, file) => sum + lines(tree.files.read(file) ?? ''),
            0,
        );
        return held > budget
            ? [
                  `${crate}: ${String(held)} lines: the crate of the door holds the addon, its keychain and the one root guard in ${String(budget)} lines of Rust outside its tests`,
              ]
            : [];
    },
    id: 'I-36',
    name: 'the door keeps its budget',
    protects:
        'the one native code the engine loads, and the one program that runs as root, stay small enough to be read whole',
};
