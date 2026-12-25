import type { Plan } from '../../../../kernel/call/call.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { CopyInput } from '../../contract/inputs.ts';
import { badPath, exists, hostFailed } from '../../contract/modes.ts';
import {
    landed,
    mostCopied,
    mostEntries,
    noFile,
    nothingThere,
    pastBound,
    readName,
} from '../domain/copy.ts';
import { joined } from '../domain/mac.ts';
import { base, folderOf } from '../domain/paths.ts';
import { looker, placer } from '../domain/scripts.ts';
import { noted, ran, words } from './carried.ts';
import type { Copier, End } from './copy.ts';
import type { Said } from './gateway/guest.ts';
import { toldOf } from './halted.ts';
import { is, isFolder, misread, standing } from './packed.ts';

type Source = { readonly folder: boolean; readonly name: string; readonly size: number };

type Place = { readonly at: string; readonly kind: string };

const decoder = new TextDecoder();

// value: a script that only reads, run in a machine through its shell.
async function asked(
    copier: Copier,
    context: Context,
    machine: string,
    script: readonly string[],
): Promise<Said> {
    const shell = await copier.dial(context, machine);
    try {
        const [text = '', ...given] = script;
        return await ran(context, shell, { machine, words: ['sh', '-c', text, 'sh', ...given] });
    } finally {
        await shell.close();
    }
}

// invariant: a source is judged as the copy judges it: one not there, one past the bounds of a copy, and a folder that
// holds a link or a device are refused. A machine is asked for its size alone, and no archive of it is made there.
async function sourceOf(copier: Copier, context: Context, from: End): Promise<Source> {
    const { machine, path } = from;
    if (machine === '') {
        return await copier.read(context, path);
    }
    const name = readName(machine, path, base(path.replace(/\/$/u, '')));
    const said = await asked(copier, context, machine, [looker, path, String(mostEntries)]);
    if (said.exit === noFile) {
        const missing = badPath.of(`${machine}:${path}: ${nothingThere}`);
        const notes = noted(said).join('; ');
        throw notes === '' ? missing : missing.adding(notes);
    }
    if (said.exit !== 0) {
        throw hostFailed.because(machine, words(said));
    }
    const [kind, ...numbers] = decoder.decode(said.output).trim().split(' ');
    const [size = 0, entries = 0, others = 0] = numbers.map(Number);
    if (others > 0) {
        throw badPath.of(`${machine}:${path}: it holds a link or a device, which no copy carries`);
    }
    if (size > mostCopied) {
        throw pastBound(`${machine}:${path}`, size);
    }
    if (entries > mostEntries) {
        throw badPath.of(`${machine}:${path}: past ${String(mostEntries)} files and folders`);
    }
    return { folder: kind === 'folder', name, size };
}

async function onMac(
    copier: Copier,
    context: Context,
    path: string,
    { overwrite, source }: { readonly overwrite: boolean; readonly source: Source },
): Promise<Place> {
    const { files, path: root } = await copier.opened(context, path);
    const at = (await isFolder(context, files, path)) ? joined(path, source.name) : path;
    const whole = joined(root, at);
    const above = folderOf(at);
    try {
        const { kind } = await standing({ context, files }, at, overwrite);
        if (!source.folder && above !== '.' && !(await isFolder(context, files, above))) {
            throw new Error(`no folder ${above}`);
        }
        return { at: whole, kind };
    } catch (error) {
        throw is(error, exists) ? exists.of(whole) : misread(whole, error);
    }
}

async function onMachine(
    copier: Copier,
    context: Context,
    to: End,
    { overwrite, source }: { readonly overwrite: boolean; readonly source: Source },
): Promise<Place> {
    const { machine, path } = to;
    const kind = source.folder ? 'folder' : 'file';
    const ended = await copier.marks.ended(context, machine);
    const asking = [placer, path, source.name, kind, ended.join(' ')];
    const said = await asked(copier, context, machine, asking);
    if (said.exit !== 0) {
        throw hostFailed.because(machine, words(said));
    }
    const answered = decoder.decode(said.output);
    const cut = answered.indexOf(' ');
    const at = landed(machine, answered.slice(cut + 1));
    const there = answered.slice(0, cut);
    if (there !== 'free' && !overwrite) {
        throw exists.of(at);
    }
    return { at, kind: there };
}

// invariant: a copy foretold reads both ends and writes at neither: it is refused where the copy would be, and says
// what it would carry, where it would land, and what there it would replace whole.
export async function copying(copier: Copier, context: Context, input: CopyInput): Promise<Plan> {
    try {
        return await foretold(copier, context, input);
    } catch (error) {
        throw await toldOf(context, copier.machines, input, error);
    }
}

async function foretold(copier: Copier, context: Context, input: CopyInput): Promise<Plan> {
    const [from, to] = await copier.ends(context, input);
    const source = await sourceOf(copier, context, from);
    const given = { overwrite: input.overwrite === 'true', source };
    const { at, kind } =
        to.machine === ''
            ? await onMac(copier, context, to.path, given)
            : await onMachine(copier, context, to, given);
    const what = `${source.folder ? 'folder' : 'file'} ${input.source}, ${String(source.size)} bytes`;
    const instead =
        kind === 'free'
            ? 'Replace nothing: nothing has that name there'
            : `Replace whole the ${kind} there, which is not kept`;
    return { steps: [`Copy the ${what}, to ${at}`, instead], writes: [at] };
}
