import { isRecord } from '@spwn/specs/systems/kernel';

import { called } from './call.ts';
import type { Use } from './call.ts';
import type { Drawer, Seen } from './draw.ts';
import type { Door, Kernel } from './ground.ts';
import { Said, told, unopened } from './said.ts';
import type { Told } from './said.ts';
import { opens } from './steps.ts';
import type { Step } from './steps.ts';

// value: the verbs that may free a file: a name taken away, replaced, or the last descriptor of a file no name holds.
const freeing = new Set<Step['verb']>(['boot.rm', 'close', 'renameat', 'unlinkat']);

// value: the tree under the run's folder, each name with what the kernel says of it, a file with what it holds; a
// folder the kernel may not list is said so.
async function treeOf(kernel: Kernel, root: string, said: Said): Promise<readonly string[]> {
    const lines: string[] = [];
    const visit = async (path: string, shown: string): Promise<void> => {
        const stat = await kernel.boot.lstat(path);
        if ('errno' in stat) {
            lines.push(`${shown}: errno ${kernel.named(stat.errno)}`);
            return;
        }
        lines.push(`${shown}: ${said.stat(stat.value)}`);
        if (stat.value.kind === 'folder') {
            const inside = await kernel.boot.readdir(path);
            if ('errno' in inside) {
                lines.push(`${shown}/: errno ${kernel.named(inside.errno)}`);
                return;
            }
            for (const name of inside.value.toSorted()) {
                await visit(`${path}/${name}`, `${shown}/${name}`);
            }
        }
    };
    await visit(root, '$root');
    return lines;
}

function succeeded(answer: unknown): boolean {
    return isRecord(answer) && 'value' in answer;
}

function tracked(step: Step, answer: unknown, said: Said, handles: number[]): void {
    if (opens(step) && isRecord(answer) && typeof answer.value === 'number') {
        handles.push(answer.value);
    }
    if (step.verb === 'close' && succeeded(answer)) {
        said.closed(step.fd);
    }
}

// value: what a run plays: steps given whole, or a seed's drawer asked for each step from what the run has seen, up to a
// length.
export type Plan =
    | { readonly drawer: Drawer; readonly length: number }
    | { readonly steps: readonly Step[] };

// value: how long the real kernel is let go before a write whose change of time may be compared: longer than a tick of
// the coarse clock Linux stamps a file's time from, so a write is never stamped with the time it was last stamped.
const tick = 12;

function nextOf(plan: Plan, at: number, seen: Seen): Step | undefined {
    if ('steps' in plan) {
        return plan.steps[at];
    }
    return at < plan.length ? plan.drawer(seen) : undefined;
}

function seenBy(said: Said, held: number, handles: readonly number[]): Seen {
    const live = handles
        .map((_fd, at) => at + 1)
        .filter((at) => said.handleOf(at, held) !== unopened);
    return { live, opened: handles.length };
}

// value: a sequence run on a kernel whose door is loaded, from the folder of the run held by its descriptor: the steps
// played, every answer made comparable, and the tree after them; every descriptor it opened is closed at the end. On a
// real kernel (`clocked`), a write that a time compared could see waits a tick of the kernel's own clock first.
export async function replayed(
    run: { readonly clocked?: boolean; readonly door: Door; readonly kernel: Kernel },
    root: string,
    plan: Plan,
): Promise<Told> {
    const { door, kernel } = run;
    const said = new Said(kernel.self.uid);
    const opened = await kernel.boot.openFolder(root);
    if ('errno' in opened) {
        throw new Error(`the run's folder cannot be held: ${kernel.named(opened.errno)}`);
    }
    const use: Use = { door, held: opened.value, kernel, root, said };
    const answers: string[] = [];
    const handles: number[] = [];
    const steps: Step[] = [];
    let step = nextOf(plan, 0, seenBy(said, opened.value, handles));
    while (step !== undefined) {
        if (run.clocked === true && step.verb === 'write' && said.remembers()) {
            await kernel.clock.timer(kernel.clock.now() + tick);
        }
        const answer = await called(use, step);
        tracked(step, answer, said, handles);
        answers.push(told(kernel, said, step, answer));
        steps.push(step);
        if (freeing.has(step.verb) && succeeded(answer)) {
            said.forget();
        }
        step = nextOf(plan, steps.length, seenBy(said, opened.value, handles));
    }
    said.forget();
    const tree = await treeOf(kernel, root, said);
    for (const [at, fd] of [opened.value, ...handles].entries()) {
        if (said.handleOf(at, opened.value) !== unopened) {
            await kernel.boot.close(fd);
        }
    }
    return { answers, steps, tree };
}

// value: where two runs of one sequence first part: the step and both answers, or the tree; nothing when they agree.
export function parted(real: Told, emulated: Told): string | undefined {
    for (const [at, answer] of real.answers.entries()) {
        if (emulated.answers[at] !== answer) {
            return `step ${String(at + 1)} ${JSON.stringify(real.steps[at])}: the real kernel answered ${answer}, the emulated one ${String(emulated.answers[at])}`;
        }
    }
    const tree = real.tree.join('\n');
    const other = emulated.tree.join('\n');
    return tree === other
        ? undefined
        : `the tree after: the real kernel holds\n${tree}\nthe emulated one\n${other}`;
}
