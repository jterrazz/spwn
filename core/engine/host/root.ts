import type { Extension } from '../../extension/extension.ts';
import { homeFiles, runAsRoot } from '../../extension/extension.ts';
import type { AdminPlan, Rooted } from '../../extension/machine.ts';
import type { Step } from '../../extension/vocabulary.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { shownWords } from '../../kernel/secret/address.ts';
import { escalates } from '../system/composition.ts';
import type { Command } from '../system/contract/local.ts';
import type { Admin, Authorized, RootPort } from '../system/contract/root.ts';

// value: a program an admin step runs, by its bare name: never a path, never an option.
const bare = /^[a-z][a-z0-9._-]*$/u;

const noun = /^[a-z][a-z0-9-]*$/u;

function stepRefusal(name: string, step: Step): string {
    const run = step.run();
    const program = run[0] ?? '';
    const sound = step.sound();
    if (sound !== undefined) {
        return `the admin plan ${name}: a step ${sound.message}`;
    }
    if (!step.root()) {
        return `the admin plan ${name}: the step ${step.does()} does not claim root`;
    }
    if (!bare.test(program)) {
        return `the admin plan ${name}: the program ${JSON.stringify(program)} is no bare name`;
    }
    return escalates(program)
        ? `the admin plan ${name}: the program ${program} reaches root by itself: an admin step names the program root runs`
        : '';
}

function planRefusal(plans: readonly AdminPlan[], at: number): string {
    const one = plans[at];
    if (one === undefined) {
        return '';
    }
    if (!noun.test(one.name) || plans.slice(0, at).some((other) => other.name === one.name)) {
        return `the admin plan ${JSON.stringify(one.name)} is no noun, or is named twice`;
    }
    if (one.does.length === 0) {
        return `the admin plan ${one.name} does nothing`;
    }
    return (
        [...one.does, ...(one.undo ?? [])]
            .map((step) => stepRefusal(one.name, step))
            .find((said) => said !== '') ?? ''
    );
}

// value: what is wrong with the plans an extension declares it needs root for: a plan that is no noun, named twice,
// or that does nothing; a step that is not sound, does not claim root, or runs a program that is no bare name or that
// reaches root by itself; plans without the grant, or the grant with none.
export function admin(e: Extension): string {
    const granted = (e.grants ?? []).includes(runAsRoot);
    const plans = e.admin ?? [];
    if (granted && plans.length === 0) {
        return `the grant ${runAsRoot} declares no plan of \`Admin\`: it would reach root for nothing`;
    }
    if (!granted && plans.length > 0) {
        return `the plans of \`Admin\` need the grant ${runAsRoot}: they run as root`;
    }
    return plans.map((_plan, at) => planRefusal(plans, at)).find((said) => said !== '') ?? '';
}

function owned(held: AdminPlan): AdminPlan {
    return { does: [...held.does], name: held.name, undo: [...(held.undo ?? [])] };
}

// invariant: the engine holds its own copy of each plan of `admin`: a plan changed after never reaches root.
export function hold(...extensions: readonly Extension[]): readonly Extension[] {
    return extensions.map((e) => (e.admin === undefined ? e : { ...e, admin: e.admin.map(owned) }));
}

// value: the plan of that name the extension declares in `admin`, as a copy of its own; none when it declares none.
export function plan(e: Extension, name: string): AdminPlan | undefined {
    const found = (e.admin ?? []).find((one) => one.name === name);
    return found === undefined ? undefined : owned(found);
}

function clean(folder: string): boolean {
    const parts = folder.split('/');
    return (
        folder !== '' &&
        !folder.startsWith('/') &&
        folder !== '.' &&
        folder !== '..' &&
        !folder.startsWith('../') &&
        parts.every((part) => part !== '' && part !== '.' && part !== '..')
    );
}

// value: what is wrong with the folders of the home an extension says it reads and removes files of: one that is no
// clean path below the home, or named twice; folders without the grant, or the grant with none.
export function homeFolders(e: Extension): string {
    const granted = (e.grants ?? []).includes(homeFiles);
    const folders = e.home ?? [];
    if (granted && folders.length === 0) {
        return `the grant ${homeFiles} names no folder of \`Home\`: it would reach the home for nothing`;
    }
    if (!granted && folders.length > 0) {
        return `the folders of \`Home\` need the grant ${homeFiles}: their files are removed`;
    }
    const wrong = folders.find(
        (folder, at) => !clean(folder) || folders.slice(0, at).includes(folder),
    );
    return wrong === undefined
        ? ''
        : `the folder of the home ${JSON.stringify(wrong)} is no clean path below it, or is named twice`;
}

function command(step: Step): Command {
    const [program = '', ...args] = step.run();
    const input = step.input();
    return { args, ...(input === undefined ? {} : { input }), program };
}

// invariant: the steps run in order, and the first that could not run, or answered a status other than 0, stops them. Its
// words are said without what an address among them hides.
async function stepped(
    context: Context,
    authorized: Authorized,
    steps: readonly Admin[],
): Promise<void> {
    for (const { command: asked } of steps) {
        const ran = await authorized.run(context, asked);
        if (ran.exit !== 0) {
            const words = shownWords([asked.program, ...(asked.args ?? [])]).join(' ');
            throw new Error(`\`${words}\` answered exit ${String(ran.exit)}`);
        }
    }
}

// invariant: the engine alone runs a declared plan: its steps and the steps that take them back reach the port as its
// own admin steps, each with its words and its exact command, asked once; the extension is handed what runs them, and
// never a step to run. It runs once, and ends once: the steps that take back what ran, then the authorization given back.
export async function root(context: Context, port: RootPort, held: AdminPlan): Promise<Rooted> {
    const does = held.does.map((step): Admin => ({ command: command(step), does: step.does() }));
    const undo = (held.undo ?? []).map((step): Admin => ({
        command: command(step),
        does: step.does(),
    }));
    const authorized = await port.authorize(context, [...does, ...undo]);
    let ran = false;
    let ended = false;
    let turn: Promise<void> = Promise.resolve();
    // invariant: the run and the end of a plan hold it one at a time, as Go's lock holds them: an end asked while the
    // steps run waits for them, so nothing is taken back before it was set.
    const alone = async (act: () => Promise<void>): Promise<void> => {
        const before = turn;
        let release: () => void = nothing;
        turn = new Promise((resolve) => {
            release = resolve;
        });
        await before;
        try {
            await act();
        } finally {
            release();
        }
    };
    return {
        end: async (ending) => {
            await alone(async () => {
                if (ended) {
                    return;
                }
                ended = true;
                const undone = ran ? await failureOf(stepped(ending, authorized, undo)) : undefined;
                const given = await failureOf(authorized.end(ending));
                joined(undone, given);
            });
        },
        run: async (running) => {
            await alone(async () => {
                if (ended || ran) {
                    throw new Error(`the admin plan ${held.name} ran or ended already`);
                }
                ran = true;
                await stepped(running, authorized, does);
            });
        },
    };
}

async function failureOf(done: Promise<void>): Promise<Error | undefined> {
    try {
        await done;
        return undefined;
    } catch (error) {
        return error instanceof Error
            ? error
            : new Error(JSON.stringify(error) ?? 'failed with nothing said');
    }
}

// invariant: what the undo and the end of a plan answered reach the caller both, as Go joins them: one alone as it
// is, two as one error that says each on its line.
function joined(undone: Error | undefined, given: Error | undefined): void {
    if (undone !== undefined && given !== undefined) {
        throw new AggregateError([undone, given], `${undone.message}\n${given.message}`);
    }
    const one = undone ?? given;
    if (one !== undefined) {
        throw one;
    }
}

function nothing(): void {
    return undefined;
}
