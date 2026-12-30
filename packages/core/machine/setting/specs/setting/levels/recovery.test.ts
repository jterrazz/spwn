import { background } from '../../../../../kernel/confirmation/context.ts';
import { confirmed, failMarker, fleet } from '../../../__tests__/setting/fleet.ts';
import { atHome } from '../../../__tests__/setting/proofs.ts';

async function recover(): Promise<void> {
    // Given - a marker cannot be saved after a successful guest write
    const first = fleet();
    failMarker(first, 'put');

    // When - apply the choice, reopen and refresh the guest
    const result = await first.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const landed = await first.values.get('dev', 'timezone');
    const { mac, dev, values } = fleet('dev', first);
    const pending = await mac.command('settings', 'levels', 'timezone');
    const retry = await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const healed = await mac.command('settings', 'levels', 'timezone');
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const changed = await values.get('dev', 'timezone');
    await confirmed(mac, 'timezone', '--all');
    const gone = await values.get('dev', 'timezone');
    const remaining = await first.memory.all(background());

    // Then - the pending choice is repaired and the guest follows later changes
    expect(result[1]).toContain('"machine":"dev","status":"failed"');
    expect(pending[1]).toContain('"pending":true');
    expect(healed[1]).not.toContain('"pending":true');
    expect([landed, retry[0], changed, gone, remaining]).toStrictEqual([
        ['utc', true],
        0,
        ['paris', true],
        ['', false],
        [],
    ]);
}
async function explicit(): Promise<void> {
    // Given - a deliberate override equals the inherited time zone
    const first = fleet();
    await first.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    failMarker(first, 'delete');

    // When - fail the marker deletion while setting the override
    const failed = await first.dev.command('settings', 'set', 'timezone', 'utc', '--on', 'dev');
    const { mac, dev, values } = fleet('dev', first);
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const retained = await values.get('dev', 'timezone');

    // Then - the explicit value survives reopening and a change to the shared choice
    expect(failed[2]).toContain('settings.store-failed');
    expect(retained).toStrictEqual(['utc', true]);
}
async function beforeEffect(): Promise<void> {
    // Given - the guest's time zone intent cannot be stored
    const first = fleet();
    failMarker(first, 'put', 'intent:timezone/dev');
    const result = await first.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const landed = await first.values.get('dev', 'timezone');

    // Then - the report names the failure and the guest receives no write
    expect(result[1]).toContain('"machine":"dev","status":"failed"');
    expect(landed).toStrictEqual(['', false]);
}

async function toldApart(): Promise<void> {
    // Given - one guest is stopped and another cannot persist its intent
    const first = fleet();
    first.stopped.add('dev');
    failMarker(first, 'put', 'intent:timezone/lab');

    // When - set the shared time zone and refresh the pending guest
    const [exit, answer, refused] = await first.mac.command(
        'settings',
        'set',
        'timezone',
        'utc',
        '--all',
    );
    const refreshed = await first.dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const body: unknown = JSON.parse(answer);

    // Then - the report distinguishes the two pending causes and both commands exit with code 1
    expect(body).toMatchObject({
        machines: [
            { machine: 'This Mac', status: 'set' },
            { machine: 'dev', status: 'stopped' },
            { machine: 'lab', status: 'failed', code: 'settings.store-failed' },
        ],
    });
    expect(refreshed[1]).toContain('"machine":"dev","status":"stopped"');
    expect([exit, refused, refreshed[0]]).toStrictEqual([1, 'call.some-not-done: dev, lab', 1]);
}

async function askedAgain(): Promise<void> {
    // Given - one guest is stopped and another failed to save its intent
    const first = fleet();
    first.stopped.add('dev');
    await first.values.set('This Mac', 'timezone', 'paris');
    failMarker(first, 'put', 'intent:timezone/lab');
    const words = ['settings', 'set', 'timezone', 'utc', '--all'];

    // When - repeat the same fleet change with a preview between attempts
    await first.mac.command(...words);
    const [, plan] = await first.mac.command(...words, '--plan');
    const [exit, answer, refused] = await first.mac.command(...words);
    const waiting = [
        await first.values.get('dev', 'timezone'),
        await first.values.get('lab', 'timezone'),
    ];
    const body: unknown = JSON.parse(answer);

    // Then - the plan and report name both waiting machines and preserve the failed status
    expect(body).toMatchObject({
        machines: [
            { machine: 'This Mac', status: 'unchanged' },
            { machine: 'dev', status: 'stopped' },
            { machine: 'lab', status: 'failed', code: 'setting.still-waits' },
        ],
    });
    expect(plan).toContain('Leave dev, which is stopped, until');
    expect(plan).toContain('Leave lab, which did not take');
    expect([exit, refused, waiting]).toStrictEqual([
        1,
        'call.some-not-done: dev, lab',
        [
            ['', false],
            ['', false],
        ],
    ]);
}

async function previous(): Promise<void> {
    // Given - a guest inherits UTC but its next machine write will fail
    const first = fleet();
    await first.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const { set } = first.values;
    Object.assign(first.values, {
        set: async (machine: string, name: string, value: string) => {
            if (machine === 'dev') {
                throw new Error('interrupted');
            }
            await set(machine, name, value);
        },
    });

    // When - set Paris for the fleet, reopen the guest and retry
    const result = await first.mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const before = await first.values.get('dev', 'timezone');
    const interrupted = await first.memory.list(background(), 'setting.levels');
    Object.assign(first.values, { set });
    const { dev, values } = fleet('dev', first);
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const after = await values.get('dev', 'timezone');

    // Then - the interrupted write keeps the inherited setting eligible for refresh
    expect(result[1]).toContain('"machine":"dev","status":"failed"');
    expect(interrupted.map((row) => row.key)).toContain('intent:timezone/dev');
    expect([before, after]).toStrictEqual([
        ['utc', true],
        ['paris', true],
    ]);
}

async function refusedEqual(): Promise<void> {
    // Given - a guest inherits blue wallpaper and cannot write its own copy
    const first = fleet();
    const blue = atHome('paint', 'blue');
    const red = atHome('paint', 'red');
    await first.mac.command('settings', 'set', 'wallpaper', 'blue', '--all');
    const before = await first.memory.all(background());
    first.dev.answer('', 70, ...blue);

    // When - request blue locally, reopen, refresh and change the fleet to red
    const failed = await first.dev.command('settings', 'set', 'wallpaper', 'blue', '--on', 'dev');
    const after = await first.memory.all(background());
    const { mac, dev, values } = fleet('dev', first);
    const retry = await dev.command('settings', 'refresh', 'wallpaper', '--on', 'dev');
    const refreshed = [...dev.ran];
    await mac.command('settings', 'set', 'wallpaper', 'red', '--all');
    const current = await values.get('dev', 'wallpaper');

    // Then - the refused write leaves no override and a later shared change reaches the guest
    expect(failed[2]).toContain('settings.not-applied: wallpaper: paint the wall blue (exit 70');
    expect(first.dev.ran).toStrictEqual([blue.join(' '), blue.join(' ')]);
    expect([retry[0], refreshed, dev.ran, current]).toStrictEqual([
        0,
        [],
        [red.join(' ')],
        ['red', true],
    ]);
    expect(after).toStrictEqual(before);
}

describe('recovery', () => {
    test(
        'a refused equal override leaves the reopened guest inheriting through refresh and change',
        refusedEqual,
    );

    test('a refused intent stops the machine write', beforeEffect);

    test(
        'a stopped machine and one that failed are told by two words, and both end the command 1',
        toldApart,
    );

    test('a choice asked again names the machines that still wait for it, and ends 1', askedAgain);

    test('the previous inherited value stays inherited when the effect fails', previous);

    test('a failed marker after the machine write can be repaired after reopening', recover);

    test('a deliberate equal override survives a failed marker deletion', explicit);
});
