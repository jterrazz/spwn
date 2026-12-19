import { stale, verbOf } from './declared.ts';
import type { Declared, DeclaredRule, Program } from './declared.ts';

const file = 'specs/architecture/__setup__/declared/confirmed.ts';

// value: the verbs of a call that destroys what it names.
const destroying = new Set([
    'delete',
    'destroy',
    'erase',
    'forget',
    'purge',
    'remove',
    'reset',
    'wipe',
]);

// value: the verbs of a call that changes the machine it is asked on, or what the program holds of it.
const changing = new Set([
    'add',
    'apply',
    'beat',
    'build',
    'cleanup',
    'clear',
    'copy',
    'cp',
    'create',
    'declare',
    'disable',
    'edit',
    'enable',
    'exec',
    'fix',
    'follow',
    'grant',
    'https',
    'init',
    'install',
    'keep',
    'move',
    'new',
    'off',
    'on',
    'open',
    'pair',
    'quit',
    'restart',
    'revoke',
    'set',
    'share',
    'sign-in',
    'sign-out',
    'ssh',
    'start',
    'stop',
    'undeclare',
    'unfollow',
    'unset',
    'unshare',
    'update',
    'use',
    'wake',
]);

// value: the four marks a declaration may carry (ACTS-MARKED), which say what it does to a machine.
const marks = new Set(['acts', 'confirm', 'plans', 'reads']);

// value: the calls marked `reads` whose verb changes, each with why it changes nothing the engine holds; a call is
// written here only once its handler was read and judged.
export const readsThough: Readonly<Record<string, string>> = {
    'library.edit':
        'it answers the path of a file of yours, which the editor the face opens changes; the engine writes nothing',
    'operations.follow':
        'it hands each change of one operation as the registry tells it, until it ended; it follows, never takes up, and writes nothing',
};

function destroys(call: Declared): string {
    if (!destroying.has(verbOf(call.name))) {
        return '';
    }
    if (call.confirm === 'undefined') {
        return `${call.at}: the call \`${call.name}\` destroys and declares no \`confirm\`: it states what is lost, so the surface asks first`;
    }
    return call.confirm === 'function'
        ? ''
        : `${call.at}: the call \`${call.name}\` declares a \`confirm\` that is no function of its input: the confirmation is the kernel's, a function that says what is lost`;
}

function marked(call: Declared, program: Program): string {
    if (!marks.has(call.mark)) {
        return `${call.at}: the call \`${call.name}\` is marked ${JSON.stringify(call.mark)}, none of acts, confirm, plans, reads: what a call does to a machine is its mark`;
    }
    const changes = changing.has(verbOf(call.name)) && call.mark === 'reads';
    return changes && !(call.name in program.readsThough)
        ? `${call.at}: the call \`${call.name}\` changes what it is asked on and is marked reads: mark it acts, confirm or plans, or write why it changes nothing in \`readsThough\``
        : '';
}

// invariant: a call whose verb destroys says what it loses by a `confirm` that is a function of its input; every call
// carries one of the four marks; a call whose verb changes is not marked `reads` but by a reason written in
// `readsThough`; a written reason names a call that still reads by such a verb.
function confirmed(program: Program): readonly string[] {
    const said = program.calls.flatMap((call) =>
        [destroys(call), marked(call, program)].filter((line) => line !== ''),
    );
    return [
        ...said,
        ...stale(
            { file, names: program.readsThough },
            program.calls,
            (call) => call.mark === 'reads' && changing.has(verbOf(call.name)),
            'call marked reads whose verb changes',
        ),
    ];
}

export const confirmedRule: DeclaredRule = {
    check: confirmed,
    id: 'W-03',
    name: 'a destructive call declares its confirmation, and every call its mark',
    protects:
        'a call that deletes, forgets or resets states what it destroys through the `confirm` of its declaration, a function of its input, so the surface asks before it runs; and a call that changes a machine says so by its mark, so nothing that acts passes as a read',
};
