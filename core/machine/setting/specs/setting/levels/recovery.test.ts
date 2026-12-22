import { background } from '../../../../../kernel/confirmation/context.ts';
import { atHome } from '../__setup__/proofs.ts';
import { confirmed, fleet } from '../__setup__/fleet.ts';

type Local = ReturnType<typeof fleet>;

function failMarker({ memory }: Local, method: 'delete' | 'put', key = 'timezone/dev'): void {
    const put = memory.put.bind(memory);
    const remove = memory.delete.bind(memory);
    let failed = false;
    const check = (name: string) => {
        if (!failed && name === key) {
            failed = true;
            throw new Error('marker refused');
        }
    };
    Object.assign(memory, {
        put: async (...args: Parameters<typeof put>) => {
            if (method === 'put') {
                check(args[2]);
            }
            await put(...args);
        },
        delete: async (...args: Parameters<typeof remove>) => {
            if (method === 'delete') {
                check(args[2]);
            }
            await remove(...args);
        },
    });
}

async function recover(): Promise<void> {
    const first = fleet();
    failMarker(first, 'put');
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
    expect(result[1]).toContain('"not reached"');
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
    const first = fleet();
    await first.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    failMarker(first, 'delete');
    const failed = await first.dev.command('settings', 'set', 'timezone', 'utc', '--on', 'dev');
    const { mac, dev, values } = fleet('dev', first);
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const retained = await values.get('dev', 'timezone');
    expect(failed[2]).toContain('settings.store-failed');
    expect(retained).toStrictEqual(['utc', true]);
}
async function beforeEffect(): Promise<void> {
    const first = fleet();
    failMarker(first, 'put', 'intent:timezone/dev');
    const result = await first.mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const landed = await first.values.get('dev', 'timezone');
    expect(result[1]).toContain('"not reached"');
    expect(landed).toStrictEqual(['', false]);
}

async function previous(): Promise<void> {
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
    const result = await first.mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const before = await first.values.get('dev', 'timezone');
    const interrupted = await first.memory.list(background(), 'setting.levels');
    Object.assign(first.values, { set });
    const { dev, values } = fleet('dev', first);
    await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
    const after = await values.get('dev', 'timezone');
    expect(result[1]).toContain('"not reached"');
    expect(interrupted.map((row) => row.key)).toContain('intent:timezone/dev');
    expect([before, after]).toStrictEqual([
        ['utc', true],
        ['paris', true],
    ]);
}

async function refusedEqual(): Promise<void> {
    const first = fleet();
    const blue = atHome('paint', 'blue');
    const red = atHome('paint', 'red');
    await first.mac.command('settings', 'set', 'wallpaper', 'blue', '--all');
    const before = await first.memory.all(background());
    first.dev.answer('', 70, ...blue);
    const failed = await first.dev.command('settings', 'set', 'wallpaper', 'blue', '--on', 'dev');
    const after = await first.memory.all(background());
    const { mac, dev, values } = fleet('dev', first);
    const retry = await dev.command('settings', 'refresh', 'wallpaper', '--on', 'dev');
    const refreshed = [...dev.ran];
    await mac.command('settings', 'set', 'wallpaper', 'red', '--all');
    const current = await values.get('dev', 'wallpaper');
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

    test('the previous inherited value stays inherited when the effect fails', previous);

    test('a failed marker after the machine write can be repaired after reopening', recover);

    test('a deliberate equal override survives a failed marker deletion', explicit);
});
