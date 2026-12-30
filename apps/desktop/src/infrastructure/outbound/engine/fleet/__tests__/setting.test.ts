import { describe, expect, test } from 'vitest';

import { line } from './bench.ts';
import { told } from './told.ts';

async function stopped() {
    // Given - the target is stopped when its settings are refreshed
    const { engine, fleet } = told();
    const run = fleet.run(
        { name: 'settings.refresh', inputs: { machine: 'tmp-bench9', name: 'timezone' } },
        { kind: 'yes' },
    );
    engine
        .of('settings.refresh')[0]
        ?.tell(line({ answer: { machines: [{ machine: 'tmp-bench9', status: 'stopped' }] } }));

    // Then - the result keeps the computer pending and says why
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: 'timezone · tmp-bench9 pending (stopped)',
    });
}

async function mixed(name: string) {
    // Given - a shared choice reaches active, unchanged, stopped and failing machines
    const { engine, fleet } = told();
    const set = name === 'settings.set';
    const run = fleet.run(
        { name, inputs: { name: 'timezone', for: 'all', ...(set ? { value: 'UTC' } : {}) } },
        { kind: 'yes' },
    );
    engine.of(name)[0]?.tell(
        line({
            answer: {
                effect: set ? 'kept' : 'forgotten',
                machines: [
                    { machine: 'dev', status: 'set' },
                    { machine: 'lab', status: 'unchanged' },
                    { machine: 'off', status: 'stopped' },
                    { machine: 'busy', status: 'failed' },
                    { machine: 'bad', status: 'failed', code: 'plugin.failed' },
                ],
            },
        }),
    );

    // Then - the message separates persistence from each machine's application result
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: `Shared timezone choice ${set ? 'saved' : 'removed'} · dev applied · lab unchanged · off pending (stopped) · busy failed · bad failed`,
    });
}

async function applied() {
    // Given - UTC is requested at the shared level
    const { engine, fleet } = told();
    const level = { kind: 'shared' } as const;
    const inputs = { name: 'timezone', value: 'UTC' };
    const run = fleet.run({ name: 'settings.set', level, inputs }, { kind: 'yes' });
    const ask = engine.of('settings.set')[0];

    // Then - the write names the shared scope and distinguishes the saved choice from application on lab
    expect([ask?.input, ask?.word]).toStrictEqual([
        { ...inputs, 'with-machines': 'true' },
        { target: 'This Mac', confirmed: true },
    ]);
    ask?.tell(line({ answer: { machines: [{ machine: 'lab', status: 'set' }] } }));
    await expect(run).resolves.toStrictEqual({
        kind: 'done',
        said: 'Shared timezone choice saved · lab applied',
    });
}

async function invalid() {
    // Given - the engine omits part of the application report
    const { engine, fleet } = told();
    const run = fleet.run(
        { name: 'settings.refresh', inputs: { machine: 'tmp-bench9', name: 'timezone' } },
        { kind: 'yes' },
    );
    engine.of('settings.refresh')[0]?.tell(line({ answer: { machines: [{ machine: 'lab' }] } }));

    // Then - the window explains the unreadable result without announcing success
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: 'timezone · could not read application results',
    });
}

function conflict() {
    // Given - a guest-specific removal also asks for a wider scope or a forwarding target
    const { fleet } = told();
    const name = 'settings.unset';
    const level = { kind: 'machine', machine: 'domekitchen-linux' } as const;

    // Then - no conflicting request is available to approve
    expect(fleet.built(name, { name, level, inputs: { name: 'timezone', for: 'all' } })).toBe(
        false,
    );
    expect(fleet.built(name, { name, level, inputs: { name: 'timezone', with: 'machines' } })).toBe(
        false,
    );
    expect(
        fleet.built(name, {
            name,
            level: { kind: 'machine', machine: 'elsewhere' },
            inputs: { name: 'timezone' },
        }),
    ).toBe(false);
}

describe('setting', () => {
    test('distinguishes a saved choice and a successful application', applied);

    test('an incomplete outcome cannot announce success', invalid);

    test('a tagged guest cannot be widened or forwarded', conflict);

    test('a stopped refresh stays pending', stopped);

    test.each(['settings.set', 'settings.unset'])(
        '%s separates the saved choice from application',
        mixed,
    );
});
