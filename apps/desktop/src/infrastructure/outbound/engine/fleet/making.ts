import type { Ran } from '../../../../application/fleet/gateway.ts';
import type { Blamed, Making, Previewed } from '../../../../application/fleet/making.ts';
import { MAKE, makingOf } from '../../../../application/fleet/making.ts';
import { once } from '../deadline.ts';
import { unreadOf } from '../unread.ts';
import type { Failure, Link, Told } from '../watched.ts';
import { plainWords, reasonOf } from '../worded.ts';
import { everyOf, listOf, textOf } from './asked.ts';
import refusals from './refusals.generated.json' with { type: 'json' };
import { NOTHING, whyOf } from './rewritten.ts';
import { wiredOf } from './wired.ts';

// value: the steps of a planned `library.new` (packages/primitives/library/internal/application/making.ts): each line of
// value: the text in its order, then what it comes to (packages/primitives/library/internal/domain/composed.ts).
const MISSING = 'Not found: ';
const UNKNOWN = 'What it comes to cannot be known: ';

// value: what the engine says a file comes to, by its title, in the words of the window, and what it says of none.
const TITLES: Readonly<Record<string, readonly [title: string, none: string]>> = {
    Base: ['Builds on', 'Nothing'],
    Image: ['System image', 'Not said in this file'],
    Packs: ['Packs', 'None'],
    Plugins: ['Plugins', 'None'],
    'Protected from deletion': ['Protected from deletion', 'No'],
    Size: ['Size', 'Not said in this file'],
    'What it may ask of Spwn': [
        'What its machines may do',
        'Look at your machines, and change none.',
    ],
};

// value: the parts a person judges first, before what the file is made of.
const FIRST = [UNKNOWN, 'What it may ask of Spwn: ', 'Protected from deletion: '];

// value: a part the file gives nothing of, which tells its person nothing. A protection said to be off does tell
// value: something when there is a base, which may have put it on.
const isSilent = (step: string, all: readonly string[]): boolean =>
    /^(?:Base|Packs|Plugins|Protected from deletion): none$/u.test(step) ||
    (step === 'Protected from deletion: no' && all.includes('Base: none'));

const rankOf = (step: string): number => {
    const at = FIRST.findIndex((start) => step.startsWith(start));
    return at === -1 ? FIRST.length : at;
};

// value: the scopes of a file as the engine words them, in those of the window.
const SCOPES: Readonly<Record<string, string>> = {
    'it also creates, changes and deletes them': 'Create, change and delete machines.',
    'it also starts and stops them, and runs commands in them':
        'Start and stop your other machines, and run commands on them.',
    'it looks at the machines': 'Look at your machines.',
};

// value: what a part comes to: each piece in the words of the window, then the file it comes from when it is another.
function pieces(said: string): string {
    const { from, own = said } = /^(?<own>[\s\S]*), from (?<from>@\S+)$/u.exec(said)?.groups ?? {};
    const all = own.split('; ');
    const scopes = all.every((one) => Object.hasOwn(SCOPES, one));
    const worded = scopes ? all.map((one) => SCOPES[one]).join(' ') : all.join(', ');
    const capital = worded.replace(/^(?:no|yes)$/u, (one) => (one === 'yes' ? 'Yes' : 'No'));
    return from === undefined ? capital : `${capital} (from ${from})`;
}

function sayOf(step: string): { readonly said: string; readonly title: string } {
    if (step.startsWith(UNKNOWN)) {
        const why = plainWords(step.slice(UNKNOWN.length));
        return { said: `Unknown until this can be read: ${why}`, title: 'What it gives' };
    }
    const { said, title } = /^(?<title>[^:`]+): (?<said>[\s\S]+)$/u.exec(step)?.groups ?? {};
    if (title === undefined || said === undefined) {
        return { said: plainWords(step), title: 'Also' };
    }
    // invariant: a part this window has no words for is still shown, in those of the engine.
    const [worded, none] = TITLES[title] ?? [title, 'None'];
    return { said: said === 'none' ? none : pieces(said), title: worded };
}

// value: the name a file gives that nothing here holds, and the folder it would come from when none is open by it.
function missingOf(step: string): string {
    const [name = plainWords(step.slice(MISSING.length)), folder] = Array.from(
        step.matchAll(/`(?<name>[^`]+)`/gu),
        (found) => found.groups?.name ?? '',
    );
    return folder === undefined ? name : `${name}, from a folder that is not open here`;
}

const word = (one: unknown): string | undefined => (typeof one === 'string' ? one : undefined);

const linesOf = (text: string): readonly string[] => text.replace(/\n$/u, '').split('\n');

// invariant: a file is shown only when the lines the engine would write are, one by one, those that were sent, and it
// invariant: says where it goes and the mark that holds it. Anything less shows nothing, and nothing can be pressed.
function previewOf(text: string, answer: unknown): Previewed {
    const [mark, steps] = [textOf(answer, 'digest'), everyOf(listOf(answer, 'steps'), word)];
    const [path, ...others] = everyOf(listOf(answer, 'writes'), word) ?? [];
    const lines = linesOf(text);
    const whole =
        steps !== undefined &&
        steps.length > lines.length &&
        steps.filter((step) => step.startsWith('Add line ')).length === lines.length &&
        lines.every((line, at) => steps[at] === `Add line ${String(at + 1)}: ${line}`);
    if (!whole || mark === undefined || mark === '' || path === undefined || others.length > 0) {
        return {
            kind: 'refused',
            said: `What would be written could not be read whole. ${NOTHING}`,
        };
    }
    const after = steps.slice(lines.length);
    return {
        kind: 'foretold',
        lines,
        mark,
        missing: after.filter((one) => one.startsWith(MISSING)).map(missingOf),
        path,
        says: after
            .filter((one) => !one.startsWith(MISSING) && !isSilent(one, after))
            .toSorted((one, other) => rankOf(one) - rankOf(other))
            .map(sayOf),
    };
}

type Why = keyof typeof refusals.unmade;

// value: why a file is not made, each beside the part of the question it is about, in the words of the window.
const WORDS: Readonly<
    Record<
        Exclude<Why, 'planMoved' | 'textInvalid' | 'textUnplanned'>,
        readonly [NonNullable<Blamed['beside']>, string]
    >
> = {
    badName: [
        'name',
        'Use lowercase letters, digits, dots and dashes, and start with a letter or a digit.',
    ],
    exists: ['name', 'A file with this name is already there. Choose another name.'],
    folderForeign: [
        'folder',
        `Other people can change this folder, or it is a link, so Spwn does not write in it. ${NOTHING}`,
    ],
    folderRefused: [
        'folder',
        `macOS does not let Spwn use this folder. ${NOTHING} Allow it in System Settings, under Privacy & Security, Files & Folders.`,
    ],
    newDiskFull: ['folder', `The disk is full. ${NOTHING} Free some space, then try again.`],
    newFolderGone: [
        'folder',
        `This folder is no longer there. ${NOTHING} Put it back, or choose another one.`,
    ],
    newFolderLocked: [
        'folder',
        `This folder is locked or read only. ${NOTHING} Unlock it in Finder, under Get Info, or choose another one.`,
    ],
    noSource: [
        'folder',
        `This folder is no longer open in Spwn. ${NOTHING} Open it again, or choose another one.`,
    ],
};

function textRefused(subject: string): Exclude<Previewed, { kind: 'foretold' }> {
    const { line, says = '' } =
        /^\S+: (?:line (?<line>\d+): )?(?<says>[\s\S]*)$/u.exec(subject)?.groups ?? {};
    const cause = plainWords(says).replace(/\.?$/u, '.');
    return {
        beside: 'text',
        kind: 'refused',
        ...(line === undefined ? {} : { line: Number(line) }),
        said: `${line === undefined ? 'This text cannot be used' : `Line ${line} cannot be used`}: ${cause} ${NOTHING}`,
    };
}

/** Why a file cannot be made, in the window's words; a refusal it has none for keeps the engine's reason alone. */
export function unpreviewed(failure: Failure): Exclude<Previewed, { kind: 'foretold' }> {
    const why = whyOf(refusals.unmade, failure);
    if (why === 'planMoved' || failure.code === refusals.changed) {
        return { kind: 'meanwhile' };
    }
    if (why === 'textInvalid' || why === 'textUnplanned') {
        return textRefused(failure.subject ?? '');
    }
    if (why === undefined) {
        return { kind: 'refused', said: `${reasonOf(failure)}. ${NOTHING}` };
    }
    const [beside, said] = WORDS[why];
    return { beside, kind: 'refused', said };
}

/** A file refused as it was written: the same words, and whether it is no longer what was shown. */
export function unmade(failure: Failure): Ran {
    const why = unpreviewed(failure);
    return why.kind === 'refused'
        ? why
        : { kind: 'refused', said: `Something changed since you read it. ${NOTHING}`, stale: true };
}

function previewed(text: string, told: Told): Previewed {
    if (told.kind === 'failure') {
        return unpreviewed(told.failure);
    }
    return told.kind === 'answer'
        ? previewOf(text, told.answer)
        : { kind: 'refused', said: unreadOf(told, 'what would be written') };
}

/** New files of the Library before they are made, by the plan of `library.new`; the engine writes nothing for it. */
export const makesOf = (link: Link): Making => ({
    foretell: async (file) => {
        const [asking] = wiredOf(makingOf(file), { devices: undefined }) ?? [];
        return asking === undefined
            ? { kind: 'refused', said: `This file is not complete. ${NOTHING}` }
            : previewed(
                  file.text,
                  await once(link, { call: MAKE, input: asking.input, word: { planned: true } }),
              );
    },
});
