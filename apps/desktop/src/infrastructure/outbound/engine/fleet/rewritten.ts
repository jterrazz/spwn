import type { Foretold, Line, Rewriting } from '../../../../application/fleet/composed.ts';
import type { Ran } from '../../../../application/fleet/gateway.ts';
import type { Failure } from '../watched.ts';
import { plainWords, reasonOf } from '../worded.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

// value: the steps of a planned `library.change` (packages/primitives/library/internal/application/changing.ts).
const ADDED = /^Add line (?<line>\d+): (?<is>[\s\S]*)$/u;
const DROPPED = /^Drop line (?<line>\d+): (?<was>[\s\S]*)$/u;
const CHANGED = /^Change line (?<line>\d+): (?<both>[\s\S]*)$/u;
const BECOMES = ' becomes ';
const FILES = 'Machinefiles it touches';
const MACHINES = 'Machines that follow one, none changed until you apply';
const SAME = 'Change nothing: ';

// value: what else the engine says of a change, in the words of the window.
const NOTICES: Readonly<Record<string, string>> = {
    'The file no longer takes from its old parent': 'It no longer takes these from its old base',
    'The file still holds a fault, which this change does not repair':
        'The file still has a fault, which this change does not repair',
    'These Machinefiles already hold a fault, so the change is not proved on them':
        'These files already have a fault, so the change could not be checked on them',
    'These build on a file nobody can read, and may reach it too':
        'These build on a file that cannot be read, and may use it too',
    'These files cannot be read, and may name it too':
        'These files cannot be read, and may use it too',
    'These machines may follow it too, nobody can read what they follow':
        'What these machines follow cannot be read, and it may be this file',
    'These sources cannot be read, and may name it too':
        'These folders cannot be read, and may use it too',
    'What the machine could ask of Spwn, and its protection, before this change cannot be known':
        'What a machine could ask of Spwn before this change cannot be read',
};

// value: a piece dropped from a file stays on the machines, whose own review offers to remove it.
const WITHDRAWN = 'Nothing is uninstalled';
const STAYS =
    'Nothing is uninstalled from a machine. When you review its changes, you choose what to remove.';

const keyOf = (text: string): string | undefined => /^[^:]*:/u.exec(text.trim())?.[0];

// invariant: a line may hold the very word that parts the old text from the new. Of several ways to part them, only the
// invariant: one whose two texts are of the same key is taken; with none or many, the step stays whole, and is said so.
function partedOf(both: string): undefined | { readonly is: string; readonly was: string } {
    const parts = both.split(BECOMES);
    const ways = parts.slice(1).map((_, index) => ({
        is: parts.slice(index + 1).join(BECOMES),
        was: parts.slice(0, index + 1).join(BECOMES),
    }));
    const alike = ways.filter(({ is, was }) => {
        const key = keyOf(was);
        return key !== undefined && key === keyOf(is);
    });
    const found = ways.length === 1 ? ways : alike;
    return found.length === 1 ? found[0] : undefined;
}

function changedOf(step: string): Line | undefined {
    const { both, line } = CHANGED.exec(step)?.groups ?? {};
    const parted = both === undefined ? undefined : partedOf(both);
    return parted && { line: Number(line), ...parted };
}

function lineOf(step: string): Line | undefined {
    const changed = changedOf(step);
    if (changed !== undefined) {
        return changed;
    }
    const written = ADDED.exec(step) ?? DROPPED.exec(step);
    const { is, line, was }: Partial<Record<string, string>> = written?.groups ?? {};
    return line === undefined
        ? undefined
        : {
              line: Number(line),
              ...(is === undefined ? {} : { is }),
              ...(was === undefined ? {} : { was }),
          };
}

const namesOf = (said: string): readonly string[] => (said === 'none' ? [] : said.split(', '));

function noticeOf(step: string): Rewriting['notices'][number] {
    if (step.startsWith(WITHDRAWN)) {
        return { names: [], said: STAYS };
    }
    const [known, said] =
        Object.entries(NOTICES).find(([one]) => step.startsWith(`${one}: `)) ?? [];
    return known === undefined || said === undefined
        ? { names: [], said: plainWords(step) }
        : { names: [plainWords(step.slice(known.length + 2))], said };
}

/** What a planned change does, from the steps the engine answers; a step this window does not know is said as it is. */
export function rewritingOf(steps: readonly string[]): Rewriting | undefined {
    if (steps.some((step) => step.startsWith(SAME))) {
        return undefined;
    }
    const after = (title: string): readonly string[] =>
        namesOf(
            steps.find((step) => step.startsWith(`${title}: `))?.slice(title.length + 2) ?? 'none',
        );
    const lines = steps.map((step) => lineOf(step));
    return {
        files: after(FILES),
        lines: lines.filter((one) => one !== undefined),
        machines: after(MACHINES),
        notices: steps
            .filter(
                (step, index) =>
                    lines[index] === undefined &&
                    !step.startsWith(`${FILES}: `) &&
                    !step.startsWith(`${MACHINES}: `),
            )
            .map(noticeOf),
    };
}

type Why = keyof typeof refusals.unwritten;

export const NOTHING = 'Nothing was written.';

// value: the cause behind a refusal, when it is words and not a command.
function causeOf(subject: string): string {
    const said = plainWords(subject.replace(/^@?[\w./-]+: /u, ''));
    return said === '' || said.includes('--') ? '' : ` ${said.replace(/\.?$/u, '.')}`;
}

// value: why a change is refused, each in the window's words, from what the engine names in its cause.
const WORDS: Readonly<
    Record<Exclude<Why, 'inherited' | 'meanwhile'>, (subject: string) => string>
> = {
    byHand: () =>
        `This part of the file is written in a way Spwn cannot change safely. ${NOTHING} Change it in your editor.`,
    diskFull: () => `The disk is full. ${NOTHING} Free some space, then try again.`,
    diskRigid: () =>
        `This disk cannot replace a file in one step. ${NOTHING} Change the file in your editor.`,
    faultFirst: (subject) =>
        `The file already has a fault, which hides what this change could break. ${NOTHING} Repair it first:${causeOf(subject)}`,
    fileLocked: () =>
        `The file is locked or read only. ${NOTHING} Unlock it in Finder, under Get Info, then try again.`,
    notHeld: () => `This file no longer has it. ${NOTHING}`,
    notInPack: () => `This pack no longer has it. ${NOTHING}`,
    notKept: () =>
        `The new file could not keep everything the old one has. ${NOTHING} Change it in your editor.`,
    notUndone: (subject) => {
        const cause = causeOf(subject);
        const way = subject.includes('hidden file')
            ? ' To see the hidden one in Finder, press Command-Shift-Period.'
            : '';
        return `The change was cut short, and two texts are left${cause === '' ? '.' : `:${cause}`} Open both files and keep the text you want in the first.${way}`;
    },
    packUnread: () =>
        `A pack of this file cannot be read, so Spwn cannot tell what comes from it. ${NOTHING} Repair or remove that pack first.`,
    parentFirst: () => `A new base is set alone. ${NOTHING} Set it first, then the rest.`,
    parentUnread: () =>
        `A file this one builds on cannot be read, so what it gives here is unknown. ${NOTHING} Repair that file first.`,
    rightsMoved: () =>
        `This base would change what a machine may ask of Spwn, or its protection. ${NOTHING} Write the same scopes in both files first.`,
    rightsUnknown: () =>
        `A file it would build on cannot be read, so what a machine could ask of Spwn is unknown. ${NOTHING}`,
    throughPack: (subject) => {
        const { pack, piece } =
            /^(?<piece>\S+) comes from (?<pack>\S+)$/u.exec(subject)?.groups ?? {};
        return pack === undefined
            ? `It comes from a pack. ${NOTHING} Change the pack instead.`
            : `${piece ?? 'It'} comes from the pack ${pack}. ${NOTHING} Remove the pack, or change it.`;
    },
    unreachablePiece: () =>
        `This file is in a folder others can use, and the piece you chose is only in yours. ${NOTHING} Put a copy of it in that folder first.`,
    valueRefused: (subject) =>
        `The file would no longer work with this change. ${NOTHING}${causeOf(subject)}`,
};

// value: the refusals that stand for a code whose sentence is new.
const MAIN: ReadonlySet<string> = new Set(['inherited', 'throughPack', 'valueRefused']);

// value: which refusal of a change a failure is: by its code, then by its sentence, which alone tells those that share
// value: one apart; the first of its code when the sentence is new.
export function whyOf<Name extends string>(
    table: Readonly<Record<Name, { readonly code: string; readonly when: string }>>,
    { code, when }: Failure,
): Name | undefined {
    const isWhy = (name: string): name is Name => Object.hasOwn(table, name);
    const rows = Object.entries<(typeof table)[Name]>(table).filter(([, one]) => one.code === code);
    const exact = rows.find(([, one]) => one.when === when)?.[0];
    const found = exact ?? rows.find(([name]) => MAIN.has(name) || rows.length === 1)?.[0];
    return found !== undefined && isWhy(found) ? found : undefined;
}

const PARTS = ['packs', 'plugins', 'size'] as const;

function inheritedIn(subject: string): Extract<Foretold, { kind: 'inherited' }> | undefined {
    const { from, key } =
        /takes its `(?<key>\w+)` from (?<from>\S+): /u.exec(subject)?.groups ?? {};
    const part = PARTS.find((one) => one === key);
    return from === undefined || part === undefined ? undefined : { from, kind: 'inherited', part };
}

const MOVED: ReadonlySet<string> = new Set([refusals.changed, refusals.unwritten.meanwhile.code]);

/** Why a change cannot be made, in the window's words; a refusal it has none for keeps the engine's reason alone. */
export function unforetold(failure: Failure): Exclude<Foretold, { kind: 'foretold' }> {
    const subject = failure.subject ?? '';
    const why = whyOf(refusals.unwritten, failure);
    if (MOVED.has(failure.code)) {
        return { kind: 'meanwhile' };
    }
    if (why === 'inherited') {
        return (
            inheritedIn(subject) ?? {
                kind: 'refused',
                said: `This part comes from a file this one builds on. ${NOTHING} Change that file instead.`,
            }
        );
    }
    return {
        kind: 'refused',
        said:
            why === undefined || why === 'meanwhile'
                ? `${reasonOf(failure)}.`
                : WORDS[why](subject),
    };
}

// invariant: a change refused for a text somebody else wrote is told apart, so its page reads that text and asks again.
export function unwritten(failure: Failure): Ran {
    const why = unforetold(failure);
    return why.kind === 'refused'
        ? why
        : {
              kind: 'refused',
              said: `The file changed since you read it. ${NOTHING}`,
              stale: true,
          };
}
