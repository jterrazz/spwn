import type { Ran } from '../../../../application/fleet/gateway.ts';
import { plainName, saidLeft, together, were } from '../../../../application/fleet/leftalone.ts';
import type { Titled } from '../../../../application/fleet/leftalone.ts';
import type { Call } from '../../../../application/fleet/model.ts';
import { READS, titledIn, UPDATE } from '../../../../application/fleet/updated.ts';
import type { Failure } from '../watched.ts';
import { everyOf, listOf, textOf } from './asked.ts';
import refusals from './refusals.generated.json' with { type: 'json' };

const words = (said: unknown): string | undefined => (typeof said === 'string' ? said : undefined);

// value: the apps an update moved, by its answer (packages/core/machine/plugin/contract/documents.ts, `Changed`): a step that
// value: only read what a manager holds moved none.
function movedIn(answer: unknown): ReadonlySet<string> | undefined {
    const steps = everyOf(listOf(answer, 'steps'), (one) => {
        const [does, plugin] = [textOf(one, 'does'), textOf(one, 'plugin')];
        return does === undefined || plugin === undefined ? undefined : { does, plugin };
    });
    return (
        steps &&
        new Set(steps.filter(({ does }) => !READS.test(does)).map((one) => plainName(one.plugin)))
    );
}

// invariant: what an update became is told from the engine's answer, never from what was asked: an app it left is said
// invariant: to be left. One whose answer has no steps moved nothing this window can name.
export function movedOf(call: Call, place: string, answer: unknown): Ran | undefined {
    const moved = call.name === UPDATE ? movedIn(answer) : undefined;
    if (moved === undefined) {
        return undefined;
    }
    const apps = titledIn(call);
    const done = apps.filter(({ plugin }) => moved.has(plainName(plugin)));
    const left = apps.filter((one) => !done.includes(one));
    const notices = everyOf(listOf(answer, 'notices') ?? [], words) ?? [];
    const why = left.length === 0 ? '' : saidLeft(left, notices);
    if (done.length === 0) {
        return { kind: 'refused', said: `Nothing was updated on ${place}. ${why}` };
    }
    const head = `Updated ${together(done)} on ${place}`;
    return {
        kind: 'done',
        moved: done.map(({ plugin }) => plugin),
        said: why === '' ? head : `${head}. ${why}`,
    };
}

// value: how the engine names the app it stopped at, those it moved before and those it did not begin
// value: (packages/core/machine/plugin, `stoppedAt`).
const STOPPED =
    /^(?<app>[^\s:]+): (?<what>.*?)(?:; updated before it: (?<done>[^;]+))?(?:; not tried: (?<later>[^;]+))?$/su;
const EXIT = /\((?<exit>exit \d+)\)(?<said>: .+)?$/su;

function causeOf(code: string, what: string): string {
    if (code === refusals.noSuchPackage) {
        return 'its package manager no longer has it as it was shown';
    }
    const { exit, said = '' } = EXIT.exec(what)?.groups ?? {};
    return exit === undefined
        ? what
        : `its package manager stopped with an error (${exit})${said.replace(/\.$/u, '')}`;
}

// value: where an update stood when it stopped; a failure that names neither those moved nor those not begun did
// value: nothing else.
function halfWay(
    apps: readonly Titled[],
    before: readonly Titled[],
    after: readonly Titled[],
): readonly string[] {
    if (before.length + after.length === 0) {
        return apps.length > 1 ? ['Nothing else was updated.'] : [];
    }
    return [
        ...(before.length === 0 ? [] : [`${together(before)} ${were(before)} updated before it.`]),
        ...(after.length === 0 ? [] : [`${together(after)} ${were(after)} not started.`]),
    ];
}

// invariant: an update that stops half way says which app it stopped at, those that were updated and those that were
// invariant: not begun, as the engine names them.
export function stoppedOf(call: Call, { code, subject = '' }: Failure): Ran | undefined {
    const codes: readonly string[] = [refusals.stepFailed, refusals.noSuchPackage];
    if (call.name !== UPDATE || !codes.includes(code)) {
        return undefined;
    }
    const apps = titledIn(call);
    const { app = '', done, later, what = '' } = STOPPED.exec(subject)?.groups ?? {};
    const named = (list = ''): readonly Titled[] => {
        const held = new Set(list.split(', ').map(plainName));
        return apps.filter(({ plugin }) => held.has(plainName(plugin)));
    };
    const [failed] = named(app);
    if (failed === undefined) {
        return {
            kind: 'refused',
            said: `The update stopped: ${subject}. Check now shows what moved.`,
        };
    }
    return {
        kind: 'refused',
        said: [
            `${failed.title} could not be updated: ${causeOf(code, what)}.`,
            ...halfWay(apps, named(done), named(later)),
        ].join(' '),
    };
}
