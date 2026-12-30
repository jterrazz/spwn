import { background } from '../../../../../kernel/confirmation/context.ts';
import { reply, shared, timezones } from '../../../__tests__/setting/answers.ts';
import { fleet } from '../../../__tests__/setting/fleet.ts';

async function refreshStopped(): Promise<void> {
    // Given - dev is stopped and the store records when intent becomes durable
    const { mac, dev, stopped, values, memory } = fleet();
    stopped.add('dev');
    const before: boolean[] = [];
    const write = values.set;
    Object.assign(values, {
        set: async (...args: Parameters<typeof write>) => {
            const rows = await memory.list(background(), 'setting.levels');
            before.push(
                rows.some(
                    (row) =>
                        row.key === 'all:timezone' &&
                        new TextDecoder().decode(row.document) ===
                            '{"kind":"setting-level","value":"utc"}',
                ),
            );
            await write(...args);
        },
    });

    // When - set UTC for all machines and refresh dev after it starts
    const change = reply(await mac.command('settings', 'set', 'timezone', 'utc', '--all'));
    const missing = await values.get('dev', 'timezone');
    const keptFirst = [...before];
    stopped.clear();
    const pending = reply(await mac.command('settings', 'levels', 'timezone'));
    const refreshed = reply(await dev.command('settings', 'refresh', 'timezone', '--on', 'dev'));
    const current = await values.get('dev', 'timezone');
    const applied = reply(await mac.command('settings', 'levels', 'timezone'));

    // Then - the choice is durable before both writes and only dev needs the retry
    expect(keptFirst).toStrictEqual([true, true]);
    expect(change).toStrictEqual({
        exit: 1,
        error: 'call.some-not-done: dev',
        body: {
            name: 'timezone',
            value: 'utc',
            machine: 'This Mac',
            effect: 'kept',
            machines: [
                { machine: 'This Mac', status: 'set' },
                { machine: 'dev', status: 'stopped' },
                { machine: 'lab', status: 'set' },
            ],
        },
    });
    expect({ missing, current }).toStrictEqual({
        missing: ['', false],
        current: ['utc', true],
    });
    expect({ pending, applied }).toStrictEqual({
        pending: {
            exit: 0,
            error: '',
            body: timezones({ machine: 'dev', ...shared, pending: true }),
        },
        applied: {
            exit: 0,
            error: '',
            body: timezones({ machine: 'dev', ...shared }),
        },
    });
    expect(refreshed).toStrictEqual({
        exit: 0,
        error: '',
        body: { machines: [{ machine: 'dev', status: 'set' }] },
    });
}

async function refusals(): Promise<void> {
    // Given - the fleet exposes settings with different scopes and requirements
    const { mac, dev } = fleet();
    const codes = [];
    const expected = [];

    // When - try invalid scopes, values, names and privileged settings
    for (const flag of ['--all', '--with-machines']) {
        const result4 = await dev.command(
            'settings',
            'set',
            'timezone',
            'utc',
            '--on',
            'dev',
            flag,
        );
        codes.push(result4[2].split(':')[0]);
        expected.push('setting.bad-level');
    }
    for (const [name = '', value = '', code = ''] of [
        ['private', 'opaque', 'setting.bad-level'],
        ['awake', 'on', 'settings.admin-step'],
        ['timezone', 'invalid', 'settings.bad-value'],
    ]) {
        const result5 = await mac.command('settings', 'set', name, value, '--all');
        codes.push(result5[2].split(':')[0]);
        expected.push(code);
    }
    const combined = await mac.command(
        'settings',
        'set',
        'timezone',
        'utc',
        '--all',
        '--with-machines',
    );
    const explicit = await mac.command(
        'settings',
        'set',
        'timezone',
        'utc',
        '--all',
        '--on',
        'This Mac',
    );

    // Then - each unsupported combination is refused and no shared choice appears
    expect([combined[2], explicit[2]]).toStrictEqual([
        'setting.bad-level: timezone',
        'setting.bad-level: timezone',
    ]);
    expect(codes).toStrictEqual(expected);
    const result6 = await mac.command('settings', 'levels');
    expect(result6[1]).not.toContain('"all":');
}

async function explicitChoice(): Promise<void> {
    // Given - the fleet already uses UTC
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');

    // When - pin UTC on dev and change the wider choice
    await dev.command('settings', 'set', 'timezone', 'utc', '--on', 'dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const local = await values.get('dev', 'timezone');
    const sibling = await values.get('lab', 'timezone');

    // Then - the explicit choice stays local and the hidden setting has no public level
    expect([local, sibling]).toStrictEqual([
        ['utc', true],
        ['paris', true],
    ]);
    const hidden = await mac.command('settings', 'levels', 'private');
    expect(hidden[2]).toBe('setting.bad-level: private');
}

async function shadowed(): Promise<void> {
    // Given - dev missed the group choice while it was stopped
    const { mac, dev, values, stopped } = fleet();
    stopped.add('dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    stopped.clear();
    const before = await values.get('dev', 'timezone');

    // When - change the wider choice, repeat the group value and refresh dev
    const result = await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const after = await values.get('dev', 'timezone');
    const repeat = await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    const pending = await mac.command('settings', 'levels', 'timezone');
    const still = await values.get('dev', 'timezone');
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const refreshed = await values.get('dev', 'timezone');

    // Then - both commands leave dev pending until refresh applies the group time zone
    expect([result[0], repeat[0], before, after, still, refreshed]).toStrictEqual([
        0,
        1,
        ['', false],
        ['', false],
        ['', false],
        ['paris', true],
    ]);
    expect(result[1]).toContain('"machine":"dev","status":"unchanged"');
    expect(repeat[1]).toContain('"machine":"dev","status":"failed"');
    expect(pending[1]).toContain('"pending":true');
    expect(pending[1]).not.toContain('"unknown":true');
}

describe('set', () => {
    test('a shadowed or repeated set leaves a restarted guest pending until refresh', shadowed);

    test(
        'the choice survives a stopped machine, is shown as pending, and is applied at its next watched refresh',
        refreshStopped,
    );

    test(
        'an explicit equal choice stays local and a hidden setting has no level to read',
        explicitChoice,
    );

    test('bad scopes, hidden values, admin steps and invalid choices never land', refusals);
});
