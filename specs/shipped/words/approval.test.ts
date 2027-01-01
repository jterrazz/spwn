import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { rulesOf } from '../../../apps/desktop/src/infrastructure/outbound/engine/fleet/observed.ts';
import config from '../../../apps/desktop/vite.config.ts';
import { as } from '../../../apps/engine/specs/whole/__setup__/apart.ts';
import {
    answers,
    endedWithin,
    homed,
    inTree,
    opened,
    placed,
    soon,
    told,
    unmade,
} from '../../../apps/engine/specs/whole/__setup__/homes.ts';
import { call } from '../../../apps/engine/specs/whole/__setup__/life.ts';
import { placeOf } from '../../../packages/core/kernel/configuration/place.ts';
import type { Channel } from '../../../packages/core/kernel/program/channels.ts';

const script = fileURLToPath(new URL('__setup__/approval.ts', import.meta.url));
const both = ['next', 'release'] as const;

afterAll(unmade);

async function listed(home: string, channel: Channel) {
    const reply: unknown = JSON.parse(
        await call(placed(home, channel), '{"call":"rules.list","input":{}}'),
    );
    if (typeof reply !== 'object' || reply === null || !('answer' in reply)) {
        throw new Error('missing rules.list answer');
    }
    return reply.answer;
}

async function enabled(home: string) {
    return await Promise.all(
        both.map(async (channel) => {
            const read = rulesOf(await listed(home, channel));
            return read?.rules.filter((one) => one.on).map((one) => one.id);
        }),
    );
}

describe('approval', () => {
    // value: two whole engines open and a program runs for each command, which a busy Mac does in close to five seconds.
    test.each(both)(
        'both copied approvals change only %s',
        async (channel) => {
            // Given - the two engines in one isolated home and this window reading its engine's rows
            const home = homed();
            const engines = both.map((one) => opened(home, {}, '/', one));
            const ids = ['old-benches', 'images'];
            const { program } = placeOf(channel);
            const approvals = [];
            try {
                for (const one of both) {
                    if (!(await soon(async () => await answers(placed(home, one).socket)))) {
                        throw new Error(`${one} did not open`);
                    }
                }
                const rows = await listed(home, channel);
                const rendered = inTree([...as(channel, script), JSON.stringify(rows)], {
                    PATH: '/usr/bin:/bin',
                });
                const lines = rendered.stdout.split('\n');

                // When - each copied command is routed solely by its first word
                const initial = await enabled(home);
                for (const [at, id] of ids.entries()) {
                    const refusal = told(home, ['rules', 'enable', id], {}, { channel });
                    const [name, ...words] = (lines[at] ?? '').split(' ');
                    const target = both.find((one) => placeOf(one).program === name);
                    const ran =
                        target === undefined
                            ? undefined
                            : told(home, words, {}, { channel: target });
                    approvals.push([
                        refusal.exit,
                        refusal.stderr.split('\n')[1],
                        ran?.exit,
                        await enabled(home),
                    ]);
                }

                // Then - each line matches its engine's refusal and the other engine stays untouched
                expect([rendered.exit, rendered.stderr, initial]).toStrictEqual([0, '', [[], []]]);
                expect(approvals).toStrictEqual(
                    ids.map((id, at) => [
                        2,
                        `  ${program} rules enable ${id} --yes`,
                        0,
                        both.map((one) => (one === channel ? ids.slice(0, at + 1) : [])),
                    ]),
                );
                expect(lines).toStrictEqual([
                    ...ids.map((id) => `${program} rules enable ${id} --yes`),
                    `${program} machines stop one && ${program} machines stop two`,
                    `${program} needs fix xyz`,
                    `${program} ports list --on dev`,
                ]);
            } finally {
                await Promise.all(engines.map(async (engine) => await engine.stdin.end()));
                await Promise.all(engines.map(async (engine) => await endedWithin(engine)));
            }
        },
        60_000,
    );

    test('source and demo builds use Next while the proof draws the release references', () => {
        // Given - the build the development bundle invokes, and the modes outside the two installed apps
        const scripts = readFileSync(
            new URL('../../../apps/desktop/package.json', import.meta.url),
            'utf8',
        );

        // When - each page is built
        const built = ['production', 'development', 'demo', 'proof'].map((mode) => {
            const page = config({ command: 'build', mode });
            const channel: unknown = page.define?.SPWN_CHANNEL;
            return [channel, page.plugins?.length];
        });

        // Then - only the demo swaps in the fixture, and an unknown channel is refused
        expect(scripts).toContain('"build:next": "vite build --mode demo"');
        expect(built).toStrictEqual([
            ['"next"', 0],
            ['"next"', 0],
            ['"next"', 1],
            ['"release"', 0],
        ]);
        expect(() => config({ command: 'build', mode: 'other' })).toThrow(
            'neither release nor next',
        );
    });

    test('both installed windows bake the bundle channel without the development fixture', () => {
        // Given - the app build used by both channels and the Vite config it invokes
        const build = readFileSync(
            new URL('../../../apps/desktop/specs/bench/build-app.sh', import.meta.url),
            'utf8',
        );

        // When - Vite prepares each production entry
        const built = both.map((mode) => {
            const page = config({ command: 'build', mode });
            const channel: unknown = page.define?.SPWN_CHANNEL;
            return [channel, page.plugins];
        });

        // Then - both carry their own channel and neither substitutes the fixture entry
        expect(build).toMatch(/^pnpm run build --mode "\$SPWN_CHANNEL"$/mu);
        expect(built).toStrictEqual([
            ['"next"', []],
            ['"release"', []],
        ]);
    });
});
