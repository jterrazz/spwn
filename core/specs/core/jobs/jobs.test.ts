import { accounts } from '@spwn/extensions/accounts';
import { activity } from '@spwn/extensions/activity';
import { automations } from '@spwn/extensions/automations';
import { awake } from '@spwn/extensions/awake';
import { ports } from '@spwn/extensions/ports';
import { servers } from '@spwn/extensions/servers';
import { storage } from '@spwn/extensions/storage';
import { settled } from '@spwn/test/double';

import type { Besides } from '../../../core.ts';
import { beatOf } from '../../../engine/engine/contract/beat.ts';
import { extensionsOf } from '../../../engine/engine/contract/extensions.ts';
import { watch as watching } from '../../../engine/facts/contract/facts.ts';
import { strict } from '../../../extension/strict.ts';
import { background, withCancel, withMaintenance } from '../../../kernel/confirmation/context.ts';
import { crashed, enable, kept } from '../__setup__/kept.ts';
import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';
import { devAndLab } from '../__setup__/steps.ts';

// value: the jobs that change what a read says, which end as acts do: each is proved below, or in the proofs of its part.
const ending = ['machinefile.nightly', 'machinefile.upkeep'];

// value: the jobs that end as no act, each with its reason: what they change is read again by its age soon enough, since
// a job that ran every minute would else have each read of its part made again every minute.
const excused: Readonly<Record<string, string>> = {
    'activity.sample': 'it measures, and what a machine uses is kept two seconds',
    'awake.guard': 'it lets go of a wake on a flat battery, and `awake.show` is kept a minute',
    'ports.tailnet': 'it looks at the tailnet, and `ports.list` is kept thirty seconds',
    'servers.check': 'it notes whether a server answers, and `servers.list` is kept thirty seconds',
};

// value: what each excuse stands on: the read, and how long it is kept at most, in seconds.
const soon: Readonly<Record<string, number>> = {
    'activity.show': 2,
    'awake.show': 60,
    'ports.list': 30,
    'servers.list': 30,
};

// value: the jobs of the core, which no list names: a beat with no extension runs each, due or not.
async function ran(): Promise<readonly string[]> {
    const on = await fleet(devAndLab);
    const beat = on.calls.find((one) => one.meta().name === beatOf.name);
    const document = await beat?.invoke(background(), JSON.stringify({ machine: 'dev' }));
    return strict(JSON.stringify(document), beatOf.answers).jobs;
}

// value: a journal the proof holds, where a rule that ran writes its line.
function journal(): NonNullable<Besides['journal']> {
    const lines: Awaited<ReturnType<NonNullable<Besides['journal']>['lines']>>[number][] = [];
    return {
        keep: async (_context, _name, _ended, { rule }) => {
            lines.push({ at: '2026-12-23T03:01:00Z', outcome: 'done', ...(rule && { rule }) });
            await Promise.resolve();
        },
        lines: async () => await Promise.resolve(lines),
    };
}

// value: a watch of one read, and how often it was told since it was last asked.
async function watched(on: Fleet, call: string, input: Readonly<Record<string, string>> = {}) {
    let told = 0;
    const [context, cancel] = withCancel(background());
    const want = [JSON.stringify({ call, input })];
    const ended = on.calls
        .find((one) => one.meta().name === 'facts.watch')
        ?.invoke(context, JSON.stringify({ want }), (document) => {
            told += strict(JSON.stringify(document), watching.answers).facts.length;
        });
    const since = async (): Promise<number> => {
        await Bun.sleep(400);
        const count = told;
        told = 0;
        return count;
    };
    await since();
    return {
        left: async () => {
            cancel();
            await ended?.catch(() => undefined);
        },
        since,
    };
}

afterEach(settled);

describe('jobs', () => {
    afterEach(released);

    // invariant: a job nobody thought of leaves an answer false for as long as it is kept, so every job of the program
    // is said to end as an act does, or excused here by its name.
    test('each job of the engine ends as an act does, or is excused by its name for a read kept a minute at most', async () => {
        // Given - the composed core with every extension
        const extensions = [
            accounts(),
            activity(),
            automations(),
            awake(),
            ports(),
            servers(),
            storage(),
        ];
        const on = await fleet(devAndLab, { extensions });

        // When - the jobs of the extensions are listed, those of the core are run, and each excused read is looked at
        const list = on.calls.find((one) => one.meta().name === extensionsOf.name);
        const document = await list?.invoke(background(), '{}');
        const parts = strict(JSON.stringify(document), extensionsOf.answers).extensions;
        const listed = parts.flatMap((part) => part.jobs.map((job) => `${part.name}.${job}`));
        const jobs = [...listed, ...(await ran())];
        const most = on.calls
            .map((one) => one.meta())
            .filter(({ name }) => name in soon)
            .map(({ fresh, name }) => [name, fresh?.most]);

        // Then - none is unknown, no excuse is left over, and each stands on what it says
        expect(jobs.toSorted()).toStrictEqual([...ending, ...Object.keys(excused)].toSorted());
        expect(Object.fromEntries(most)).toStrictEqual(soon);
    });

    test('a machine the engine starts by itself reaches an open watch, and a look that finds nothing to do does not', async () => {
        // Given - lab, kept running, and a watch of its servers
        const { on, tick } = await kept();
        await enable(on);
        await on.run('machines', 'start', 'lab');
        const watch = await watched(on, 'servers.list', { machine: 'lab' });

        // When - the engine looks, lab stops by itself, which an act has read again, and the engine looks again
        await tick();
        const calm = await watch.since();
        crashed(on, 'lab');
        await on.run('machines', 'keep', 'lab');
        const stopped = await watch.since();
        await tick();
        const started = await watch.since();
        await watch.left();

        // Then - the look that did nothing was not told, and the stop and the start were
        expect([calm, stopped > 0, started > 0]).toStrictEqual([0, true, true]);
    });

    test('a rule that runs at night reaches an open watch of the rules, once that night', async () => {
        // Given - a rule on, and a watch of the rules
        const held = journal();
        const { on } = await kept(100, { besides: () => ({ journal: held }) });
        await on.run('rules', 'enable', 'difference');
        const watch = await watched(on, 'rules.list');
        const context = withMaintenance(background(), () => () => undefined);
        const beat = async (minutes: number): Promise<boolean> => {
            const at = new Date(2026, 11, 23, 3, minutes).getTime();
            await on.core.beats.tick(context, at, () => undefined);
            return (await watch.since()) > 0;
        };

        // When - the machines are first seen, then beaten twice that night
        const told = [await beat(0), await beat(1), await beat(2)];
        await watch.left();

        // Then - the beat that ran the rule was told alone
        expect(told).toStrictEqual([false, true, false]);
    });
});
