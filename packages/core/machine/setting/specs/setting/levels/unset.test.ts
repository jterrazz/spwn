import { confirmed, fleet, seen } from '../../../__tests__/setting/fleet.ts';

async function checkResult(): Promise<void> {
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    const state1 = await values.get('dev', 'timezone');
    await dev.command('settings', 'set', 'timezone', 'utc', '--on', 'dev');
    const result1 = await confirmed(dev, 'timezone', '--on', 'dev');
    const state2 = await values.get('dev', 'timezone');
    const result2 = await mac.command('settings', 'unset', 'timezone', '--with-machines');
    expect(result2[2]).toContain('confirmation.needed: 3 machines affected');
    const kept = await values.get('dev', 'timezone');
    const result3 = await mac.command(
        'settings',
        'unset',
        'timezone',
        '--with-machines',
        '--yes',
        '--seen',
        seen(result2[2]),
    );
    const state3 = await values.get('dev', 'timezone');
    const result4 = await mac.command('settings', 'levels', 'timezone');
    expect(result4[1]).not.toContain('"with":');
    await confirmed(mac, 'timezone', '--all');
    const state4 = await values.get('dev', 'timezone');
    expect([result1[0], result3[0], kept]).toStrictEqual([0, 0, ['paris', true]]);
    expect([state1, state2, state3, state4]).toStrictEqual([
        ['paris', true],
        ['paris', true],
        ['utc', true],
        ['', false],
    ]);
}

async function shadowed(): Promise<void> {
    const { mac, dev, values, stopped } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    stopped.add('dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    stopped.clear();
    const before = await values.get('dev', 'timezone');
    const question = await mac.command('settings', 'unset', 'timezone', '--all');
    const asked = await values.get('dev', 'timezone');
    const answer = await mac.command(
        'settings',
        'unset',
        'timezone',
        '--all',
        '--yes',
        '--seen',
        seen(question[2]),
    );
    const after = await values.get('dev', 'timezone');
    const pending = await mac.command('settings', 'levels', 'timezone');
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const refreshed = await values.get('dev', 'timezone');
    expect(question[2]).toContain('confirmation.needed: 0 machines affected');
    expect([before, asked, after, refreshed]).toStrictEqual([
        ['utc', true],
        ['utc', true],
        ['utc', true],
        ['paris', true],
    ]);
    const waits = '"machine":"dev","status":"failed","code":"setting.still-waits"';
    expect([answer[0], answer[1].includes(waits), answer[2]]).toStrictEqual([
        1,
        true,
        'call.some-not-done: dev',
    ]);
    expect([pending[1].includes('"pending":true'), pending[1].includes('"all":')]).toStrictEqual([
        true,
        false,
    ]);
}

// value: `--with-machines` removed twice while dev is stopped and waits for the choice it falls back to.
async function twice(): Promise<void> {
    const { mac, dev, stopped, values } = fleet();
    stopped.add('dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    const first = await confirmed(mac, 'timezone', '--with-machines');
    const again = await confirmed(mac, 'timezone', '--with-machines');
    const waiting = await values.get('dev', 'timezone');
    stopped.clear();
    const refreshed = await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const taken = await values.get('dev', 'timezone');
    expect(first[1]).toContain('"machine":"dev","status":"stopped"');
    expect([first[0], first[2], again[0], waiting]).toStrictEqual([
        1,
        'call.some-not-done: dev',
        2,
        ['', false],
    ]);
    expect(again[2]).toContain('settings.not-set');
    expect([refreshed[0], taken]).toStrictEqual([0, ['paris', true]]);
}

async function equal(): Promise<void> {
    const { mac } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await mac.command('settings', 'set', 'timezone', 'utc', '--with-machines');
    const question = await mac.command('settings', 'unset', 'timezone', '--with-machines');
    expect(question[2]).toContain('confirmation.needed: 0 machines affected');
}

function failOnce({ files, memory, values }: ReturnType<typeof fleet>, source: string): void {
    let armed = true;
    const check = (target: boolean) => {
        if (armed && target) {
            armed = false;
            throw new Error('one inspection failed');
        }
    };
    if (source === 'file') {
        const get = files.get.bind(files);
        Object.assign(files, {
            get: (key: string) => {
                check(key === 'dev');
                return get(key);
            },
        });
    } else if (source === 'marker') {
        const get = memory.get.bind(memory);
        Object.assign(memory, {
            get: async (...args: Parameters<typeof get>) => {
                check(args[2] === 'timezone/dev');
                return await get(...args);
            },
        });
    } else {
        const { get } = values;
        Object.assign(values, {
            get: async (...args: Parameters<typeof get>) => {
                check(args[0] === 'dev');
                return await get(...args);
            },
        });
    }
}

async function unreadable(): Promise<void> {
    const answers = [];
    for (const source of ['file', 'marker', 'value']) {
        const local = fleet();
        const { mac, values } = local;
        await mac.command('settings', 'set', 'timezone', 'utc', '--all');
        failOnce(local, source);
        const question = await mac.command('settings', 'unset', 'timezone', '--all');
        const before = await values.get('dev', 'timezone');
        const stale = await mac.command(
            'settings',
            'unset',
            'timezone',
            '--all',
            '--yes',
            '--seen',
            seen(question[2]),
        );
        const answer = await mac.command(
            'settings',
            'unset',
            'timezone',
            '--all',
            '--yes',
            '--seen',
            seen(stale[2]),
        );
        const after = await values.get('dev', 'timezone');
        answers.push([
            question[2].includes('This Mac, lab. Also possibly affected: dev'),
            before,
            stale[2].includes('confirmation.needed'),
            answer[0],
            after,
        ]);
    }
    expect(answers).toStrictEqual(
        Array.from({ length: 3 }, () => [true, ['utc', true], true, 0, ['', false]]),
    );
}

async function stillUnknown(): Promise<void> {
    const local = fleet();
    const { mac, values } = local;
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    failOnce(local, 'file');
    const listing = await mac.command('settings', 'levels', 'timezone');
    failOnce(local, 'file');
    const question = await mac.command('settings', 'unset', 'timezone', '--all');
    failOnce(local, 'file');
    const answer = await mac.command(
        'settings',
        'unset',
        'timezone',
        '--all',
        '--yes',
        '--seen',
        seen(question[2]),
    );
    const after = await values.get('dev', 'timezone');
    expect(listing[1]).toContain('"unknown":true');
    expect(answer[1]).toContain('"machine":"dev","status":"failed"');
    expect(after).toStrictEqual(['utc', true]);
}

async function expanded(): Promise<void> {
    const { mac, files, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    files.set('dev', '{"timezone":"paris"}');
    const question = await mac.command('settings', 'unset', 'timezone', '--all');
    files.clear();
    const answer = await mac.command(
        'settings',
        'unset',
        'timezone',
        '--all',
        '--yes',
        '--seen',
        seen(question[2]),
    );
    const after = await values.get('dev', 'timezone');
    const listing = await mac.command('settings', 'levels', 'timezone');
    expect(question[2]).not.toContain('dev');
    expect(answer[2]).toContain('confirmation.needed');
    expect(answer[2]).toContain('dev');
    expect(after).toStrictEqual(['utc', true]);
    expect(listing[1]).toContain('"all":"utc"');
}

describe('unset', () => {
    test('a one-shot inspection failure names a possibly affected inheritor', unreadable);

    test(
        'unknown inspection stays visible and a failed strict read skips the effect',
        stillUnknown,
    );

    test('a newly affected machine requires a new question before anything changes', expanded);

    test(
        'removing a shadowed choice names a restarted guest that still waits, and ends 1',
        shadowed,
    );

    test(
        'a removal never ends 0, asked once or twice, while a machine waits for the choice left',
        twice,
    );

    test('an equal fallback changes no resolved value', equal);

    test('yes removes the nearest choice and reapplies the one above', checkResult);
});
