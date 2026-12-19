import { stale } from './declared.ts';
import type { Declared, DeclaredRule, Program } from './declared.ts';

const file = 'specs/architecture/__setup__/declared/pathed.ts';

// value: the words an input is named by that may name a place of the Mac that answers, judged from the input's name
// and the noun its command names, never from its help.
const placeWords = [
    'destination',
    'file',
    'folder',
    'mount',
    'path',
    'project',
    'source',
    'target',
    'url',
    'workspace',
];

// value: the far calls whose input is named as a place and is none of the Mac that answers, each with why; a call is
// written here only once its input was read and judged. The oracle's `agents.list` and `projects.show` left with the
// Agent and OS spaces (DECISIONS "beta 1.0 is the Machine domain alone").
export const notAPlace: Readonly<Record<string, string>> = {
    'ports.declare':
        "`--url` is the address a route is reached at, kept in the machine's table and never opened by this Mac",
};

function takesAPath(call: Declared): boolean {
    return Object.values(call.inputs).some((input) => input.path);
}

// value: whether an input of a call is marked a path, takes a path or a URL, or is named as a place, by its own name
// or by the noun whose list it names.
function takesAPlace(call: Declared): boolean {
    return (
        takesAPath(call) ||
        Object.entries(call.inputs).some(
            ([name, input]) =>
                input.takes === 'path' ||
                input.takes === 'url' ||
                placeWords.some((word) => name.includes(word) || (input.of ?? '').includes(word)),
        )
    );
}

function pathed(call: Declared, program: Program): string {
    if (call.here && !call.far && !takesAPath(call)) {
        return `${call.at}: says ${call.name} names a path of the Mac that answers, and it is not far: only a far call is refused a path`;
    }
    if (takesAPath(call) && !call.here) {
        return `${call.at}: ${call.name} takes an input marked path and says no \`here\`: a path of the Mac that answers is judged by its \`here\``;
    }
    const unjudged = call.far && !call.here && takesAPlace(call);
    return unjudged && !(call.name in program.notAPlace)
        ? `${call.at}: ${call.name} is reached from a paired Mac and takes a place of the Mac that answers: mark the input \`path\` and declare \`here\`, or write why it is none in \`notAPlace\``
        : '';
}

// invariant: a call that says `here` is far, or takes an input marked path, which every call declares beside one; an input marked path is judged by a `here`; a far call with an input
// named as a place says `here` or is written in `notAPlace` with its reason; a written reason names a far call that
// still takes such an input and says no `here`.
function placed(program: Program): readonly string[] {
    const said = program.calls.map((call) => pathed(call, program)).filter((line) => line !== '');
    return [
        ...said,
        ...stale(
            { file, names: program.notAPlace },
            program.calls,
            (call) => call.far && !call.here && takesAPlace(call),
            'far call that takes a place',
        ),
    ];
}

export const pathedRule: DeclaredRule = {
    check: placed,
    id: 'L-21',
    name: 'a far call that takes a path says which of its inputs is one of this Mac',
    protects:
        "a paired Mac never makes the Mac that answers read, write or remember one of its own files, folders or projects: a far call, by its declaration or by its extension's command, whose input takes a path or a URL, or is named a path, a folder, a project, a file, a workspace, a URL, a source, a destination, a target or a mount, declares `here`, or this rule names why it is not one",
};
