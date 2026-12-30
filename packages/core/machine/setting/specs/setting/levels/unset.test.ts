import { reply, shared, timezones } from '../../../__tests__/setting/answers.ts';
import { confirmed, fleet, seen } from '../../../__tests__/setting/fleet.ts';

async function releaseOverrides(): Promise<void> {
    // Given - the group time zone overrides UTC for the whole fleet
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    const group = await values.get('dev', 'timezone');

    // When - add a local override and remove each level in turn
    await dev.command('settings', 'set', 'timezone', 'utc', '--on', 'dev');
    const local = await confirmed(dev, 'timezone', '--on', 'dev');
    const inherited = await values.get('dev', 'timezone');
    const question = await mac.command('settings', 'unset', 'timezone', '--with-machines');

    const kept = await values.get('dev', 'timezone');
    const removed = await mac.command(
        'settings',
        'unset',
        'timezone',
        '--with-machines',
        '--yes',
        '--seen',
        seen(question[2]),
    );
    const fallback = await values.get('dev', 'timezone');
    const levels = reply(await mac.command('settings', 'levels', 'timezone'));
    await confirmed(mac, 'timezone', '--all');
    const cleared = await values.get('dev', 'timezone');

    // Then - removal reveals Paris, then UTC, then an unset value after the final confirmation
    expect(question[2]).toContain('confirmation.needed: 3 machines affected');
    expect(levels).toStrictEqual({
        exit: 0,
        error: '',
        body: timezones({ machine: 'dev', ...shared }),
    });
    expect([local[0], removed[0], kept]).toStrictEqual([0, 0, ['paris', true]]);
    expect([group, inherited, fallback, cleared]).toStrictEqual([
        ['paris', true],
        ['paris', true],
        ['utc', true],
        ['', false],
    ]);
}

async function shadowed(): Promise<void> {
    // Given - a stopped guest missed the group setting that overrides the fleet
    const { mac, dev, values, stopped } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    stopped.add('dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');
    stopped.clear();
    const before = await values.get('dev', 'timezone');

    // When - remove the wider choice after restart and refresh the guest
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

    // Then - the removal reports the pending guest and only refresh applies Paris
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
    // Given - a stopped guest waits for the value that removal would expose
    const { mac, dev, stopped, values } = fleet();
    stopped.add('dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');

    // When - confirm removal twice and refresh the guest after restart
    const first = await confirmed(mac, 'timezone', '--with-machines');
    const again = await confirmed(mac, 'timezone', '--with-machines');
    const waiting = await values.get('dev', 'timezone');
    stopped.clear();
    const refreshed = await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const taken = await values.get('dev', 'timezone');

    // Then - neither removal reports success and refresh applies the remaining choice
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
    // Given - UTC is set at the fleet and group levels
    const { mac } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await mac.command('settings', 'set', 'timezone', 'utc', '--with-machines');
    const question = await mac.command('settings', 'unset', 'timezone', '--with-machines');

    // Then - the question reports zero affected machines when the group override is removed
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
    // Given - a first inspection may lose a file, marker or value
    const answers = [];

    // When - compare the incomplete review with the one after a successful read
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

    // Then - each question names the possible inheritor and a fresh review allows removal
    expect(answers).toStrictEqual(
        Array.from({ length: 3 }, () => [true, ['utc', true], true, 0, ['', false]]),
    );
}

async function stillUnknown(): Promise<void> {
    // Given - a guest that inherits UTC loses access to its Machinefile
    const local = fleet();
    const { mac, values } = local;
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    failOnce(local, 'file');

    // When - read its levels and attempt a strict change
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

    // Then - the listing shows uncertainty and failed inspection leaves the guest unchanged
    expect(listing[1]).toContain('"unknown":true');
    expect(answer[1]).toContain('"machine":"dev","status":"failed"');
    expect(after).toStrictEqual(['utc', true]);
}

async function expanded(): Promise<void> {
    // Given - dev has its own file while UTC is shared
    const { mac, files, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    files.set('dev', '{"timezone":"paris"}');

    // When - review removal, remove the file and submit the old digest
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

    // Then - the old review cannot remove UTC and the new question includes dev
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

    test('yes removes the nearest choice and reapplies the one above', releaseOverrides);
});
