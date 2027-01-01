import type { Plan } from '@spwn/core/kernel/call/call';
import { program } from '@spwn/core/kernel/configuration/place';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import { meanwhile } from '../../contract/changing.ts';
import type { Changed } from '../../contract/documents.ts';
import type { ChangeInput } from '../../contract/inputs.ts';
import { notYours, unreadable } from '../../contract/modes.ts';
import { errMeanwhile, ForeignError } from '../../contract/ports.ts';
import { fileOf } from '../domain/layout.ts';
import { linesOf } from '../domain/lines.ts';
import { named as nameOf } from '../domain/name.ts';
import type { Name } from '../domain/name.ts';
import { amended } from './amending.ts';
import type { Place, Sources } from './gateway/gateways.ts';
import { foreign, found } from './reading.ts';
import type { Found } from './reading.ts';
import { sumOf, touchedBy } from './touching.ts';
import type { Touched } from './touching.ts';
import { verdictOf, weighed } from './weighing.ts';
import type { Weight } from './weighing.ts';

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

const withdrawn = `Nothing is uninstalled: \`${program} machinefile apply --on <machine> --remove\` takes back what was dropped`;

function named(says: string, names: readonly string[]): readonly string[] {
    return names.length === 0 ? [] : [`${says}: ${names.join(', ')}`];
}

// invariant: what nobody could read is said, and never taken for what the change leaves alone.
function noticesOf(
    input: ChangeInput,
    { unread, unsure }: Touched,
    { faulty, parted, still, unknown }: Weight,
): readonly string[] {
    return [
        ...((input.drop ?? []).length === 0 ? [] : [withdrawn]),
        ...named('The file still holds a fault, which this change does not repair', still),
        ...named('The file no longer takes from its old parent', parted),
        ...named(
            'What the machine could ask of Spwn, and its protection, before this change cannot be known',
            unknown,
        ),
        ...named('These sources cannot be read, and may name it too', unread),
        ...named('These files cannot be read, and may name it too', unsure.files),
        ...named('These build on a file nobody can read, and may reach it too', unsure.above),
        ...named(
            'These machines may follow it too, nobody can read what they follow',
            unsure.machines,
        ),
        ...named(
            'These Machinefiles already hold a fault, so the change is not proved on them',
            faulty,
        ),
    ];
}

// value: the pieces a change drops, none when it asks anything else beside.
function droppedBy(input: ChangeInput): readonly Name[] {
    const rest = [input.image, input.extends, input.cpus, input.memory, input.disk];
    return (input.add ?? []).length > 0 || rest.some((one) => one !== '')
        ? []
        : (input.drop ?? []).map((one) => nameOf(one));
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
    const verdict =
        entry.kind.word === machinefile
            ? await verdictOf(sources, context, name.toString())
            : undefined;
    const data = encoder.encode(
        await amended(sources, context, { file, shown: path, verdict }, input),
    );
    const lines = linesOf(new TextDecoder().decode(raw), new TextDecoder().decode(data));
    const touched = await touchedBy(sources, context, name);
    const change = { data, dropped: droppedBy(input), extending: input.extends !== '', file };
    const { files } = touched;
    const notices =
        lines.length === 0
            ? []
            : noticesOf(input, touched, await weighed(sources, context, { ...change, files }));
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
