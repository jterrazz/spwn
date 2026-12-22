import { describe, expect, test } from 'vitest';

import { nextEngine } from '../engine.ts';
import { lined } from '../fleet/__tests__/bench.ts';
import type { Lined } from '../fleet/__tests__/bench.ts';
import type { Heard, Timer, Word } from '../watched.ts';

// value: one call asked of the engine, with its word, held until a proof tells it what to say.
type Held = {
    readonly call: string;
    readonly input: unknown;
    readonly tell: (heard: Heard) => void;
    readonly word: undefined | Word;
};

// value: a clock that never moves, for calls asked once.
const STILL: Timer = { after: () => () => undefined, now: () => new Date(Date.UTC(2026, 11, 4)) };

// value: an engine whose every call is held until a proof tells it what to say.
function holding(): { readonly asked: Held[]; readonly transport: Lined } {
    const asked: Held[] = [];
    return {
        asked,
        transport: lined((call, input, tell, word) => {
            asked.push({ call, input, tell, word });
            return () => undefined;
        }),
    };
}

function line(value: unknown): Heard {
    return { kind: 'line', line: JSON.stringify(value) };
}

// value: two steps as the engine says them: the refresh of apt's lists as root, and a script that cannot say its writes.
const STEPS = [
    {
        does: 'refresh the lists of apt',
        plugin: '@spwn/git',
        root: true,
        writes: ['/var/lib/apt/lists'],
    },
    {
        does: 'run a script for tool',
        plugin: 'tool',
        unknown: 'it runs a script, whose writes are not declared',
        writes: [],
    },
];

describe('planned', () => {
    test('a plan is asked once as a read with no word, and answers its steps, or the refusal in the window words', async () => {
        // Given - the plans of two installs on dev, one of a plugin no source holds
        const on = holding();
        const engine = nextEngine(on.transport, STILL, 'Spwn');
        const shown = engine.plan({
            arguments: { machine: 'dev', plugin: '@spwn/git' },
            call: 'plugins.plan',
        });
        const refused = engine.plan({
            arguments: { machine: 'dev', plugin: 'nowhere' },
            call: 'plugins.plan',
        });

        // When - the engine answers the first with its steps, and refuses the second
        on.asked[0]?.tell(
            line({ answer: { digest: '0123456789abcdef', machine: 'dev', steps: STEPS } }),
        );
        on.asked[1]?.tell(
            line({
                failure: {
                    code: 'plugins.unknown',
                    subject: 'nowhere',
                    when: 'no source of the Library holds this plugin',
                },
            }),
        );

        // Then - each asked once, as a read: no target, no yes, no name; the steps as the engine said them
        expect(on.asked.map(({ call, input, word }) => ({ call, input, word }))).toStrictEqual([
            { call: 'plugins.plan', input: { machine: 'dev', plugin: '@spwn/git' }, word: {} },
            { call: 'plugins.plan', input: { machine: 'dev', plugin: 'nowhere' }, word: {} },
        ]);
        await expect(shown).resolves.toStrictEqual({
            digest: '0123456789abcdef',
            state: 'planned',
            steps: [
                { does: 'refresh the lists of apt', root: true, writes: ['/var/lib/apt/lists'] },
                {
                    does: 'run a script for tool',
                    root: false,
                    unknown: 'it runs a script, whose writes are not declared',
                    writes: [],
                },
            ],
        });
        await expect(refused).resolves.toStrictEqual({
            state: 'refused',
            why: 'no source of the Library holds this plugin: nowhere',
        });
    });

    test('a plan the engine answers in a shape this desktop cannot read, or never answers, is refused', async () => {
        // Given - three plans
        const on = holding();
        const engine = nextEngine(on.transport, STILL, 'Spwn');
        const odd = engine.plan({
            arguments: { machine: 'dev', plugin: 'a' },
            call: 'plugins.plan',
        });
        const gone = engine.plan({
            arguments: { machine: 'dev', plugin: 'b' },
            call: 'plugins.plan',
        });
        const unnamed = engine.plan({
            arguments: { machine: 'dev', plugin: 'c' },
            call: 'plugins.plan',
        });

        // When - the first is answered with steps that say nothing, no engine answers the second, and the third
        // When - says its steps with no digest that names them
        on.asked[0]?.tell(
            line({
                answer: { digest: '0123456789abcdef', machine: 'dev', steps: [{ root: true }] },
            }),
        );
        on.asked[1]?.tell({ at: '/sock', kind: 'absent', said: 'no such file' });
        on.asked[2]?.tell(line({ answer: { machine: 'dev', steps: STEPS } }));

        // Then - none is a plan to show, so no word can follow it: a plan the install cannot hand back is no plan
        await expect(odd).resolves.toStrictEqual({
            state: 'refused',
            why: 'the engine answered a plan this desktop cannot read',
        });
        await expect(gone).resolves.toStrictEqual({ state: 'refused', why: 'no engine answers' });
        await expect(unnamed).resolves.toStrictEqual({
            state: 'refused',
            why: 'the engine answered a plan this desktop cannot read',
        });
    });

    test('a plan with no step is a plan: the machine holds it already', async () => {
        // Given - the plan of a plugin the machine carries
        const on = holding();
        const planned = nextEngine(on.transport, STILL, 'Spwn').plan({
            arguments: { machine: 'dev', plugin: '@spwn/git' },
            call: 'plugins.plan',
        });

        // When - the engine answers no step
        on.asked[0]?.tell(
            line({ answer: { digest: 'fedcba9876543210', machine: 'dev', steps: [] } }),
        );

        // Then - it is shown as a plan of nothing to run
        await expect(planned).resolves.toStrictEqual({
            digest: 'fedcba9876543210',
            state: 'planned',
            steps: [],
        });
    });
});
