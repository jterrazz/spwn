import type { Plan } from '@spwn/core/kernel/call/call';
import { program } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { meanwhile, valueRefused } from '../../contract/changing.ts';
import type { Changed } from '../../contract/documents.ts';
import type { ChangeInput } from '../../contract/inputs.ts';
import { invalid, notYours, unreadable } from '../../contract/modes.ts';
import { errMeanwhile, ForeignError } from '../../contract/ports.ts';
import { fileOf, judged } from '../domain/layout.ts';
import { linesOf } from '../domain/lines.ts';
import { amended } from './amending.ts';
import type { Place, Sources, Verdict } from './gateway/gateways.ts';
import { foreign, found, proposing } from './reading.ts';
import type { Found } from './reading.ts';
import { sumOf, touchedBy } from './touching.ts';
import type { Touched } from './touching.ts';

const encoder = new TextEncoder();

// value: how many times a file somebody else keeps writing is read again before the change is refused.
const tries = 3;

const machinefile = 'machinefile';

// value: a change ready to write: the file as it was read, the text it takes, and what is said of it.
type Ready = {
    readonly data: Uint8Array;
    readonly file: Found;
    readonly place: Place;
    readonly says: Changed;
};

async function verdictOf(sources: Sources, context: Context, name: string): Promise<Verdict> {
    if (sources.judge === undefined) {
        throw valueRefused.of(`${name}: nothing here can read it as a plan does`);
    }
    return await sources.judge(context, name);
}

// invariant: a change that gives the file, or a Machinefile that reaches it, a fault it did not have is refused before
// anything is written, in the words of whoever refuses it. One already there is no fault of the change.
async function unbroken(
    sources: Sources,
    context: Context,
    {
        data,
        file,
        files,
    }: Pick<Touched, 'files'> & { readonly data: Uint8Array; readonly file: Found },
): Promise<void> {
    const { kind } = file.entry;
    const had = judged(kind, file.raw).faults;
    const wrong = judged(kind, data).faults.find((says) => !had.includes(says));
    if (wrong !== undefined) {
        throw invalid.of(`${file.name.toString()}: ${wrong}`);
    }
    const proposed = proposing(context, file.name, data);
    for (const one of files) {
        const before = await verdictOf(sources, context, one);
        const after = await verdictOf(sources, proposed, one);
        const refusal = after.refused.find((says) => !before.refused.includes(says));
        if (refusal !== undefined) {
            throw valueRefused.of(`${one}: ${refusal}`);
        }
    }
}

const withdrawn = `Nothing is uninstalled: \`${program} machinefile apply --on <machine> --remove\` takes back what was dropped`;

function noticesOf(input: ChangeInput, { unread }: Touched): readonly string[] {
    return [
        ...((input.drop ?? []).length === 0 ? [] : [withdrawn]),
        ...(unread.length === 0
            ? []
            : [`These sources cannot be read, and may name it too: ${unread.join(', ')}`]),
    ];
}

async function readied(sources: Sources, context: Context, input: ChangeInput): Promise<Ready> {
    const file = await found(sources, context, input.name);
    const { entry, name, pinned, raw } = file;
    if (pinned.place === undefined) {
        throw notYours.of(input.name);
    }
    if (input.seen !== '' && input.seen !== sumOf(raw)) {
        throw meanwhile.of(`${name.toString()} is no longer the text you read`);
    }
    const path = pinned.place.where(fileOf(entry));
    const { given } =
        entry.kind.word === machinefile
            ? await verdictOf(sources, context, name.toString())
            : { given: undefined };
    const data = encoder.encode(
        await amended(sources, context, { file, given, shown: path }, input),
    );
    const lines = linesOf(new TextDecoder().decode(raw), new TextDecoder().decode(data));
    const touched = await touchedBy(sources, context, name);
    if (lines.length > 0) {
        await unbroken(sources, context, { data, file, files: touched.files });
    }
    const notices = lines.length === 0 ? [] : noticesOf(input, touched);
    return {
        data,
        file,
        place: pinned.place,
        says: {
            name: name.toString(),
            path,
            changed: lines.length > 0,
            lines,
            files: touched.files,
            machines: touched.machines,
            ...(notices.length === 0 ? {} : { notices }),
        },
    };
}

function unwritten(name: string, error: unknown): Error {
    return error instanceof ForeignError
        ? foreign[error.what].because(name, error)
        : unreadable.because(name, error);
}

// invariant: the text written is the one made from the text just read, and only in its place: when somebody else wrote
// the file between the two, theirs stays and the change is made again over it, three times at most.
export async function changed(
    sources: Sources,
    context: Context,
    input: ChangeInput,
): Promise<Changed> {
    for (let asked = 0; asked < tries; asked += 1) {
        const { data, file, place, says } = await readied(sources, context, input);
        if (!says.changed) {
            return says;
        }
        try {
            await place.replace(context, fileOf(file.entry), { data, was: file.raw });
            return says;
        } catch (error) {
            if (error !== errMeanwhile) {
                throw unwritten(says.name, error);
            }
        }
    }
    throw meanwhile.of(`${input.name} kept changing`);
}

function spoken(one: { readonly is?: string; readonly line: number; readonly was?: string }) {
    const at = `line ${String(one.line)}`;
    if (one.was === undefined) {
        return `Add ${at}: ${one.is ?? ''}`;
    }
    return one.is === undefined
        ? `Drop ${at}: ${one.was}`
        : `Change ${at}: ${one.was.trim()} becomes ${one.is.trim()}`;
}

function told(what: string, names: readonly string[]): string {
    return names.length === 0 ? `${what}: none` : `${what}: ${names.join(', ')}`;
}

// invariant: a change foretold is refused where the change is, and writes nothing.
export async function changing(
    sources: Sources,
    context: Context,
    input: ChangeInput,
): Promise<Plan> {
    const { says } = await readied(sources, context, input);
    if (!says.changed) {
        return { steps: [`Change nothing: ${says.name} already reads so`], writes: [] };
    }
    return {
        steps: [
            ...says.lines.map((one) => spoken(one)),
            told('Machinefiles it touches', says.files),
            told('Machines that follow one, none changed until you apply', says.machines),
            ...(says.notices ?? []),
        ],
        writes: [says.path],
    };
}
