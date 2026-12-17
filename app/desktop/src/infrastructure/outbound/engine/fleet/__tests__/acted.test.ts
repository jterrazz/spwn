import { describe, expect, test } from 'vitest';

import { line } from './bench.ts';
import { told } from './told.ts';

async function stopped() {
    const { engine, fleet } = told();
    const run = fleet.run(
        { name: 'settings.refresh', inputs: { machine: 'tmp-bench4', name: 'timezone' } },
        { kind: 'yes' },
    );
    engine
        .of('settings.refresh')[0]
        ?.tell(line({ answer: { machines: [{ machine: 'tmp-bench4', status: 'not reached' }] } }));
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: 'timezone · tmp-bench4 pending (not reached)',
    });
}

async function mixed(name: string) {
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
                    { machine: 'off', status: 'not reached' },
                    { machine: 'busy', status: 'not reached', code: 'setting.denied' },
                    { machine: 'bad', status: 'failed', code: 'plugin.failed' },
                ],
            },
        }),
    );
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: `Shared timezone choice ${set ? 'saved' : 'removed'} · dev applied · lab unchanged · off pending (not reached) · busy failed (setting.denied) · bad failed (plugin.failed)`,
    });
}

async function applied() {
    const { engine, fleet } = told();
    const level = { kind: 'shared' } as const;
    const inputs = { name: 'timezone', value: 'UTC' };
    const run = fleet.run({ name: 'settings.set', level, inputs }, { kind: 'yes' });
    const ask = engine.of('settings.set')[0];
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
    const { engine, fleet } = told();
    const run = fleet.run(
        { name: 'settings.refresh', inputs: { machine: 'tmp-bench4', name: 'timezone' } },
        { kind: 'yes' },
    );
    engine.of('settings.refresh')[0]?.tell(line({ answer: { machines: [{ machine: 'lab' }] } }));
    await expect(run).resolves.toStrictEqual({
        kind: 'refused',
        said: 'timezone · could not read application results',
    });
}

function conflict() {
    const { fleet } = told();
    const name = 'settings.unset';
    const level = { kind: 'machine', machine: 'development-linux' } as const;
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

describe('acted', () => {
    test('distinguishes a saved choice and a successful application', applied);

    test('an incomplete outcome cannot announce success', invalid);

    test('a tagged guest cannot be widened or forwarded', conflict);

    test('a stopped refresh stays pending', stopped);

    test.each(['settings.set', 'settings.unset'])(
        '%s separates the saved choice from application',
        mixed,
    );
});
