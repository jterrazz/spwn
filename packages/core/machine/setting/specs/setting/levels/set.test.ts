import { background } from '../../../../../kernel/confirmation/context.ts';
import { fleet } from '../../../__tests__/setting/fleet.ts';

async function checkResult(): Promise<void> {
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
    const [exit, answer] = await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const body: unknown = JSON.parse(answer);
    expect(body).toMatchObject({
        machines: [
            { machine: 'This Mac', status: 'set' },
            { machine: 'dev', status: 'stopped' },
            { machine: 'lab', status: 'set' },
        ],
    });
    const missing = await values.get('dev', 'timezone');
    const keptFirst = [...before];
    stopped.clear();
    const result1 = await mac.command('settings', 'levels');
    expect(result1[1]).toContain('"pending":true');
    const result2 = await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const current = await values.get('dev', 'timezone');
    const result3 = await mac.command('settings', 'levels');
    expect([exit, keptFirst, missing, result2[0], current]).toStrictEqual([
        1,
        [true, true],
        ['', false],
        0,
        ['utc', true],
    ]);
    expect(result3[1]).not.toContain('"pending":true');
}

async function refusals(): Promise<void> {
    const { mac, dev } = fleet();
    const codes = [];
    const expected = [];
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
    expect([combined[2], explicit[2]]).toStrictEqual([
        'setting.bad-level: timezone',
        'setting.bad-level: timezone',
    ]);
    expect(codes).toStrictEqual(expected);
    const result6 = await mac.command('settings', 'levels');
    expect(result6[1]).not.toContain('"all":');
}

async function explicitChoice(): Promise<void> {
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await dev.command('settings', 'set', 'timezone', 'utc', '--on', 'dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const local = await values.get('dev', 'timezone');
    const sibling = await values.get('lab', 'timezone');
    expect([local, sibling]).toStrictEqual([
        ['utc', true],
        ['paris', true],
    ]);
    const hidden = await mac.command('settings', 'levels', 'private');
    expect(hidden[2]).toBe('setting.bad-level: private');
}

async function shadowed(): Promise<void> {
    const { mac, dev, values, stopped } = fleet();
    stopped.add('dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    stopped.clear();
    const before = await values.get('dev', 'timezone');
    const result = await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const after = await values.get('dev', 'timezone');
    const repeat = await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    const pending = await mac.command('settings', 'levels', 'timezone');
    const still = await values.get('dev', 'timezone');
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const refreshed = await values.get('dev', 'timezone');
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
        checkResult,
    );

    test(
        'an explicit equal choice stays local and a hidden setting has no level to read',
        explicitChoice,
    );

    test('bad scopes, hidden values, admin steps and invalid choices never land', refusals);
});
