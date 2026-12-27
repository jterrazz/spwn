import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { isUnfinished } from '../../../../desktop/src/application/fleet/unfinished.ts';
import { lineOf } from '../../../../desktop/src/infrastructure/inbound/window/overlays/__tests__/ended.ts';
import { linesOf } from '../../../../desktop/src/infrastructure/outbound/engine/fleet/reports.ts';
import { endedWithin, following, homed, soon, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call } from '../__setup__/life.ts';
import { adds, digestOf, openedOver, reopened, started } from './__setup__/fleet.ts';
import { asked, followed, replaced } from './__setup__/repairs.ts';

afterAll(async () => {
    await unmade();
});

const files = {
    'machinefiles/dev.yaml':
        "kind: machinefile\nsummary: 'A machine with one tool.'\nplugins:\n    - '@fleet/tool'\n",
    'plugins/tool.yaml':
        "kind: plugin\nsummary: 'A tool apt installs.'\napp:\n    install:\n        apt: tool\n",
};
const on = ['--on', 'dev'];
const dev = { id: 'dev', name: 'dev' };

// value: a whole Machinefile applied under the digest of its plan, as the command asks it, then as the window does.
const asks = {
    command: async (place: Place, seen: string): Promise<void> => {
        const words = ['machinefile', 'apply', ...on, '--seen', seen, '--yes', '--json'];
        const run = following(place.home, words, adds);
        await soon(() => run.said() !== '');
        await run.interrupt();
    },
    window: async (place: Place, seen: string): Promise<void> => {
        const input = { machine: 'dev', seen };
        await call(place, JSON.stringify({ call: 'machinefile.apply', confirmed: true, input }));
    },
};

// value: the answer of `journal.show`, the whole-file installations it holds with their time taken out, and what the
// window concludes from that same answer.
async function told(place: Place) {
    const read: unknown = JSON.parse(await call(place, '{"call":"journal.show","input":{}}'));
    const answer: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'answer') : undefined;
    const kept: unknown =
        typeof answer === 'object' && answer !== null ? Reflect.get(answer, 'lines') : undefined;
    const applies = (Array.isArray(kept) ? kept : [])
        .filter((one: unknown) => JSON.stringify(one).includes('"call":"machinefile.apply"'))
        .map((one: object) => ({ ...one, at: '', took: 0 }));
    return { applies, isLeft: isUnfinished(linesOf(answer) ?? [], dev) };
}

const line = (ending: 'cut' | 'done') => ({ ...lineOf(ending, 'dev'), at: '', took: 0 });

describe('cut', () => {
    // invariant: the engine says itself that a setup was begun and did not end well, after it was opened again, whoever
    // asked it, and the window offers to continue it on that word alone.
    test.each(['command', 'window'] as const)(
        'an apply asked by the %s and cut by the end of the engine is left to continue once the engine is back, and no more once it ended well',
        async (by) => {
            // Given - an Ubuntu that follows a file, whose apt holds once it installs
            const { engine, place } = await openedOver('linux');
            await started(place);
            followed(place, files);
            asked(place, 'machinefile', 'follow', '@fleet/dev', ...on);
            const planned = () => digestOf(asked(place, 'machinefile', 'plan', ...on).stdout);
            const seen = planned();
            const [held, release] = [join(homed(), 'held'), join(homed(), 'release')];
            const sudo = readFileSync(join(place.machines, 'programs', 'sudo'), 'utf8');
            const repair = replaced(
                place,
                'sudo',
                `case "$*" in *install*) : > '${held}'; while [ ! -e '${release}' ]; do /bin/sleep 0.1; done ;; esac\n${sudo}`,
            );
            const before = await told(place);

            // When - the engine ends in the middle of the apply, is opened again, then the file is applied to its end
            const cut = Promise.allSettled([asks[by](place, seen)]);
            const isHeld = await soon(() => existsSync(held));
            await engine.stdin.end();
            const ended = await endedWithin(engine);
            await cut;
            writeFileSync(release, '');
            repair();
            const next = await reopened(place);
            const after = await told(place);
            await call(place, '{"call":"machines.start","input":{"name":"dev"}}');
            await asks[by](place, planned());
            const last = await told(place);
            await next.stdin.end();
            await endedWithin(next);

            // Then - the engine keeps a line of each, the ones the window is proved on, and the window reads them so
            expect([isHeld, ended]).toStrictEqual([true, 0]);
            expect(before).toStrictEqual({ applies: [], isLeft: false });
            expect(after).toStrictEqual({ applies: [line('cut')], isLeft: true });
            expect(last).toStrictEqual({ applies: [line('cut'), line('done')], isLeft: false });
        },
        240_000,
    );
});
