import { app, program } from '../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Doctor, Finding } from '../../contract/life.ts';
import type { Process } from './gateway/process.ts';
import { sentence } from './sentence.ts';
import { unreadIn } from './unread.ts';
import type { Damaged } from './unread.ts';

// value: what an engine that died left and Spwn could not settle by itself, each with its way out.
export type Left = (
    context: Context,
) => Promise<readonly { readonly repair: string; readonly says: string }[]>;

// value: why what runs the machines cannot run them, as the space that gives them reads it: its name and its state, the
// failure behind it, and its repair; none when it stands, or when what the list was refused with is no word of it.
export type Broken = (
    context: Context,
    refused?: unknown,
) => Promise<undefined | { readonly repair: string; readonly says: string; readonly why: unknown }>;

// value: what is said while what runs the machines is still being put in place; none when it is not.
export type Preparing = (context: Context) => Promise<string | undefined>;

// value: what the doctor asks of the machines and of the memory.
type Asked = {
    readonly broken?: Broken | undefined;
    readonly damaged?: Damaged | undefined;
    readonly left?: Left | undefined;
    readonly names: (context: Context) => Promise<readonly string[]>;
    readonly preparing?: Preparing | undefined;
};

// value: what is said when no program of the name is on the PATH sent: a link where the install links it, outside that
// PATH, is never asked to be made again.
async function unfound(running: Process): Promise<readonly Finding[]> {
    const linked = (await running.linked?.()) ?? '';
    if (linked !== '') {
        return [
            {
                check: 'path',
                says: `${program} is linked in ${linked}, which is not on the PATH of the terminal that asked, so that terminal cannot run ${app} by its name`,
                repair: `add ${linked} to PATH in the profile of your shell, open a new terminal, then run doctor again`,
            },
        ];
    }
    const bundled = running.bundled?.() ?? '';
    const source =
        bundled === ''
            ? '"$PWD/Contents/Resources/bin/spwn"'
            : `'${bundled.replaceAll("'", String.raw`'\''`)}'`;
    const select =
        bundled === '' ? `change directory to the installed ${app}.app bundle, then ` : '';
    return [
        {
            check: 'install',
            says: `no program named ${program} is on PATH, so a terminal cannot run ${app}`,
            repair: `${select}link ${program} into a folder on PATH with \`ln -s ${source} ~/.local/bin/${program}\`, then run doctor again`,
        },
    ];
}

// invariant: a PATH is judged only when the caller sent one: the command line sends the terminal's (plan amendment
// 121 (a)), and a caller that sends none, as the desktop app or a terminal that sets no PATH, is told nothing of it,
// never that no program of Spwn is on a PATH no one read (plan amendment 120, the T5-STORIES-2 read's finding 1).
async function installed(path: string, running: Process): Promise<readonly Finding[]> {
    if (path === '') {
        return [];
    }
    const { own, path: first } = (await running.first?.(program, path.split(':'))) ?? {
        own: false,
        path: '',
    };
    if (first === '') {
        return await unfound(running);
    }
    return own
        ? []
        : [
              {
                  check: 'path',
                  says: `another program comes first on PATH under the name of ${app}, so a terminal runs it instead: ${first}`,
                  repair: `remove that program, or put the folder of this ${app} before its folder on PATH`,
              },
          ];
}

// invariant: an engine whose last start was refused is told with that refusal and its repair alone, never by the
// advice to open it, which ends in the same refusal.
async function unopened(context: Context, running: Process): Promise<readonly Finding[]> {
    if (running.answers()) {
        return [];
    }
    const socket = (await running.stale?.()) ?? '';
    const refused = await running.refused?.(context);
    const unread =
        'the records of its memory, the program that runs its machines, its permissions, its needs and the link to each paired Mac are not checked';
    return [
        ...(socket === ''
            ? []
            : [
                  {
                      check: 'socket',
                      says: `a socket is left at the place of the engine, and no engine answers on it: ${socket}`,
                      repair: `open ${app}: its engine removes a socket that answers nobody before it binds its own`,
                  },
              ]),
        refused === undefined
            ? {
                  check: 'open',
                  says: `${app} is not open, so ${unread}`,
                  repair: `open ${app}, then run doctor again`,
              }
            : {
                  check: 'open',
                  says: `${app} is not open, and its engine refused to open the last time: ${refused.says}. Until it opens, ${unread}`,
                  repair: refused.repair,
              },
    ];
}

async function unsettled(context: Context, left: Left | undefined): Promise<readonly Finding[]> {
    try {
        const all = (await left?.(context)) ?? [];
        return all.map((one) => ({ check: 'images', ...one }));
    } catch (error) {
        return [
            {
                check: 'images',
                says: `what an interrupted image build or update left could not be read: ${sentence(error)}`,
                repair: 'run doctor again',
            },
        ];
    }
}

// invariant: what runs the machines is named with its state and its own repair where the space can tell them; a list
// that answered no machine is no proof it stands, since a missing one answers that too.
async function broken(
    context: Context,
    of: Broken | undefined,
    refused?: unknown,
): Promise<readonly Finding[]> {
    const found = await of?.(context, refused);
    return found === undefined
        ? []
        : [
              {
                  check: 'hypervisor',
                  says: `${found.says}: ${sentence(found.why)}`,
                  repair: found.repair,
              },
          ];
}

// invariant: while what runs the machines is still being put in place, nothing waits for it and nothing of it is a
// fault, before the machines are listed or after: the note says it alone.
async function machinesOf(context: Context, given: Asked): Promise<Doctor> {
    const early = await given.preparing?.(context);
    if (early !== undefined) {
        return { findings: [], note: early };
    }
    let findings: readonly Finding[];
    let listed = true;
    try {
        await given.names(context);
        findings = await broken(context, given.broken);
    } catch (error) {
        listed = false;
        const named = await broken(context, given.broken, error);
        const unnamed = {
            check: 'hypervisor',
            says: `the program that runs the machines does not answer: ${sentence(error)}`,
            repair: 'check that the program that runs the machines is installed where it installs itself, and answers, then run doctor again',
        };
        findings = named.length === 0 ? [unnamed] : named;
    }
    const late = findings.length === 0 ? undefined : await given.preparing?.(context);
    if (late !== undefined) {
        return { findings: [], note: late };
    }
    // invariant: what an update left is read from the guests, so it is asked only of a program that stands: one that is
    // missing is said once.
    const stands = listed && findings.length === 0;
    return { findings: [...findings, ...(stands ? await unsettled(context, given.left) : [])] };
}

// invariant: the doctor writes nothing, and starts no program but the one that runs the machines, asked to list them
// by the engine alone: it reads the place of the program's state, the program the caller's terminal finds first by
// its name in the PATH the caller sends, never the PATH of the process that answers, then, in the engine, which records
// of the memory cannot be read, whether the program that runs the machines answers and what an interrupted build or
// update of an image left, and otherwise whether an engine answers. It says each thing that is wrong with its repair, in
// the order of the checks.
export async function doctor(
    context: Context,
    input: { readonly path: string },
    given: Asked & { readonly process: Process },
): Promise<Doctor> {
    const running = given.process;
    const foreign = (await running.foreign?.()) ?? '';
    const findings: Finding[] = [
        ...(foreign === ''
            ? []
            : [
                  {
                      check: 'state',
                      says: `the folder of ${app}'s state is not its own: ${foreign}`,
                      repair: `move aside what stands at that place, then open ${app}: its engine makes its own folder there`,
                  },
              ]),
        ...(await installed(input.path, running)),
    ];
    if (running.held?.() !== true) {
        return { findings: [...findings, ...(await unopened(context, running))] };
    }
    const records = await unreadIn(context, given.damaged);
    const machines = await machinesOf(context, given);
    return { ...machines, findings: [...findings, ...records, ...machines.findings] };
}
