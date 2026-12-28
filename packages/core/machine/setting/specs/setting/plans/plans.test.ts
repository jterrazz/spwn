import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { writes } from '../../../../../kernel/step/step.ts';
import { Effect } from '../../../../../plugin/plugin.ts';
import { failMarker, fleet } from '../../../__tests__/setting/fleet.ts';
import { awake, homed, motd, painted, wallpaper } from '../../../__tests__/setting/proofs.ts';
import { Store } from '../../../__tests__/setting/shelf.adapter.ts';
import { over } from '../../../composition.ts';

type Fleet = ReturnType<typeof fleet>;
type Asked = { readonly command: Fleet['mac']['command'] };

// value: what a command answers for `--plan`: its document, or the refusal it ends with.
async function planned(machine: Asked, ...words: readonly string[]): Promise<unknown> {
    const [exit, answered, refused] = await machine.command('settings', ...words, '--plan');
    return exit === 0 ? JSON.parse(answered) : refused;
}

// value: every value and every level kept, and what ran on the guest.
async function kept({ dev, memory, values }: Fleet): Promise<unknown> {
    const rows = await memory.list(background(), 'setting.levels');
    const held = [];
    for (const machine of ['This Mac', 'dev', 'lab']) {
        held.push(await values.get(machine, 'timezone'), await values.get(machine, 'wallpaper'));
    }
    return structuredClone([held, rows.map((row) => row.key), [...dev.ran]]);
}

// value: a setting whose step says the second word of its value alone, so the whole value is nowhere in its words.
const sign = new Effect({
    name: 'sign',
    set: (value) => [writes(`hang ${value.split(' ')[1] ?? ''}`, ['hang'], '.sign')],
    summary: 'The sign on the door.',
});

// value: a machine whose values are kept by the brick alone, with one home that has a door.
async function alone() {
    const store = new Store({ name: 'timezone', values: ['utc'] });
    const homes = homed({ box: { '.motd': '# >>> spwn setting motd >>>\nhis\n' }, dev: {} });
    const part = over(store, store, homes, [wallpaper, motd, awake, sign]);
    await store.set('lab', 'motd', 'hi');
    return {
        box: newMachine('box', part),
        dev: painted('dev', part),
        lab: newMachine('lab', part),
    };
}

const refusedAlike = [
    'set volume 3',
    'set timezone mars',
    'set wallpaper none',
    'set awake on',
    'unset timezone',
    'unset volume',
];

describe('plans', () => {
    test('a value foretold says the one there, the one written and each step, and changes nothing', async () => {
        // Given - a machine whose timezone is utc
        const world = fleet();
        const { dev } = world;
        await dev.command('settings', 'set', '--on', 'dev', 'timezone', 'utc');
        const before = await kept(world);

        // When - another value, the same one, and a colour of the wall are foretold
        const other = await planned(dev, 'set', '--on', 'dev', 'timezone', 'paris');
        const same = await planned(dev, 'set', '--on', 'dev', 'timezone', 'utc');
        const wall = await planned(dev, 'set', '--on', 'dev', 'wallpaper', 'blue');
        const after = await kept(world);

        // Then - each says what it would do, and nothing ran or was kept
        expect(other).toStrictEqual({
            steps: ['Set timezone to "paris" on dev, which has "utc"'],
            writes: ['settings.values/dev/timezone'],
        });
        expect(same).toMatchObject({ steps: ['Set timezone again to "utc" on dev'] });
        expect(wall).toStrictEqual({
            steps: [
                'Set wallpaper to "blue" on dev, which has no value of it',
                'paint the wall blue',
            ],
            writes: ['settings.values/dev/wallpaper', 'dev:.wall'],
        });
        expect(after).toStrictEqual(before);
    });

    test('a block foretold names its file and what becomes of it, in the words of the change', async () => {
        // Given - a machine with a home and no block, then one with the block of Spwn's
        const { dev } = await alone();

        // When - the block is foretold and written, then foretold again, and its removal foretold
        const first = await planned(dev, 'set', '--on', 'dev', 'motd', 'hi');
        await dev.command('settings', 'set', '--on', 'dev', 'motd', 'hi');
        const again = await planned(dev, 'set', '--on', 'dev', 'motd', 'hi');
        const back = await planned(dev, 'unset', '--on', 'dev', 'motd');
        const show = await dev.command('settings', 'show', '--on', 'dev', 'motd');

        // Then - each says the file, one already written writes none, and the block is still kept
        const at = 'settings.values/dev/motd';
        expect(first).toStrictEqual({
            steps: [
                'Set motd to "hi" on dev, which has no value of it',
                'write the block of .motd',
            ],
            writes: [at, 'dev:.motd'],
        });
        expect(again).toStrictEqual({
            steps: [
                'Set motd again to "hi" on dev',
                'the block of .motd is already as Spwn writes it',
            ],
            writes: [at],
        });
        expect(back).toStrictEqual({
            steps: ['Forget motd on dev, which has "hi"', 'take back the block of .motd'],
            writes: [at, 'dev:.motd'],
        });
        expect(show[1]).toContain('"value":"hi"');
    });

    test.each(refusedAlike)('settings %s is refused by its plan as by itself', async (asking) => {
        // Given - a machine with no value
        const { dev } = await alone();
        const [verb = '', ...given] = asking.split(' ');

        // When - the change is foretold, then asked with its word
        const plan = await planned(dev, verb, '--on', 'dev', ...given);
        const word = verb === 'unset' ? ['--yes'] : [];
        const asked = await dev.command('settings', verb, '--on', 'dev', ...given, ...word);

        // Then - both are refused in the same words
        expect(asked[0]).not.toBe(0);
        expect(plan).toBe(asked[2]);
    });

    test('a damaged block and a home with no door are refused by the plan', async () => {
        // Given - a machine whose block never ends, and one whose home has no door
        const { box, lab } = await alone();

        // When - each is foretold
        const damaged = await planned(box, 'set', '--on', 'box', 'motd', 'hi');
        const shut = await planned(lab, 'unset', '--on', 'lab', 'motd');

        // Then - each is refused as the change would be
        expect(damaged).toContain('settings.damaged-block: motd: .motd');
        expect(shut).toBe('settings.no-home: motd on lab: no door reaches this home');
    });

    test('a secret in a value is never shown by a plan', async () => {
        // Given - a machine with a home
        const { dev } = await alone();
        const secret = `ghp_${'a1B2'.repeat(9)}`;

        // When - a text that holds a token is foretold
        const plan = JSON.stringify(await planned(dev, 'set', '--on', 'dev', 'motd', secret));

        // Then - its length alone is said
        expect(plan).toContain('a text of 40 characters');
        expect(plan).not.toContain(secret);
    });

    test.each([
        ['a token', `ghp_${'a1B2'.repeat(9)}`],
        ['a long text', 'blue '.repeat(60).trim()],
        ['a control character', 'blue\u0007sky'],
    ])('%s that a step repeats in its own words is hidden there too', async (_name, value) => {
        // Given - a setting whose step says the value it is given
        const { dev } = await alone();

        // When - the value is foretold
        const plan = await planned(dev, 'set', '--on', 'dev', 'wallpaper', value);

        // Then - the step says its length, as the first line does
        const length = `a text of ${String(value.length)} characters`;
        expect(plan).toMatchObject({
            steps: [
                `Set wallpaper to ${length} on dev, which has no value of it`,
                `paint the wall ${length}`,
            ],
        });
    });

    test('a step that says a part of a value, and that part a secret, is not shown', async () => {
        // Given - a setting whose step says one word of its value
        const { dev } = await alone();
        const secret = `ghp_${'a1B2'.repeat(9)}`;

        // When - a value whose word is a token is foretold, then one that holds none
        const hidden = await planned(dev, 'set', '--on', 'dev', 'sign', `open ${secret}`);
        const plain = await planned(dev, 'set', '--on', 'dev', 'sign', 'open late');

        // Then - the first step is withheld, and the second in its own words
        expect(JSON.stringify(hidden)).not.toContain(secret);
        expect(hidden).toMatchObject({
            steps: [
                'Set sign to a text of 45 characters on dev, which has no value of it',
                'words that are not shown, for they hold a secret or a control character',
            ],
        });
        expect(plain).toMatchObject({
            steps: ['Set sign to "open late" on dev, which has no value of it', 'hang late'],
        });
    });

    test('a refresh after an interrupted change says the note it repairs', async () => {
        // Given - a choice for all that reached dev, its note of the level refused
        const world = fleet();
        const { dev, mac } = world;
        failMarker(world, 'put');
        await mac.command('settings', 'set', 'timezone', 'utc', '--all');
        const before = await kept(world);

        // When - the refresh of dev is foretold, made, then foretold again
        const plan = await planned(dev, 'refresh', 'timezone', '--on', 'dev');
        const after = await kept(world);
        await dev.command('settings', 'refresh', 'timezone', '--on', 'dev');
        const again = await planned(dev, 'refresh', 'timezone', '--on', 'dev');

        // Then - the plan names the repair and makes none, and once made there is none to say
        expect(plan).toStrictEqual({
            steps: [
                'Leave dev as it is, at "utc", and repair the note of its level, which an interrupted change left',
            ],
            writes: ['setting.levels/timezone/dev'],
        });
        expect(after).toStrictEqual(before);
        expect(again).toStrictEqual({ steps: ['Leave dev as it is, at "utc"'], writes: [] });
    });

    test('a choice for every machine says what each one gets, and is what the choice then does', async () => {
        // Given - This Mac with no value, dev stopped, and lab with its own
        const world = fleet();
        const { mac, stopped, values } = world;
        await values.set('lab', 'timezone', 'utc');
        stopped.add('dev');
        const before = await kept(world);

        // When - a choice for all is foretold, then made
        const plan = await planned(mac, 'set', 'timezone', 'paris', '--all');
        const after = await kept(world);
        const [, done] = await mac.command('settings', 'set', 'timezone', 'paris', '--all');

        // Then - each machine is named, nothing had changed, and the choice did the same
        expect(plan).toStrictEqual({
            steps: [
                'Choose "paris" as timezone for every machine, none so far',
                'Set timezone to "paris" on This Mac, which has no value of it',
                'Leave dev, which is stopped, until `spwn-next settings refresh timezone --on dev` once it runs',
                'Leave lab as it is, at "utc"',
            ],
            writes: [
                'setting.levels/all:timezone',
                'settings.values/This Mac/timezone',
                'setting.levels/timezone/This Mac',
            ],
        });
        expect(after).toStrictEqual(before);
        expect(JSON.parse(done)).toMatchObject({
            machines: [{ status: 'set' }, { status: 'stopped' }, { status: 'unchanged' }],
        });
    });

    test('a removal and a refresh say the level each machine falls back to', async () => {
        // Given - paris for every machine, and utc by dev's own choice
        const world = fleet();
        const { dev, mac, values } = world;
        await mac.command('settings', 'set', 'timezone', 'paris', '--all');
        await dev.command('settings', 'set', '--on', 'dev', 'timezone', 'utc');
        await values.unset('This Mac', 'timezone');
        const before = await kept(world);

        // When - dev's choice, a refresh of This Mac and the choice for all are foretold
        const own = await planned(dev, 'unset', '--on', 'dev', 'timezone');
        const refresh = await planned(mac, 'refresh', 'timezone');
        const all = await planned(mac, 'unset', 'timezone', '--all');
        const after = await kept(world);

        // Then - each says what is left, and nothing changed
        expect(own).toMatchObject({
            steps: [
                'Forget the choice of dev for timezone, which then has the one above it, "paris"',
                'Set timezone to "paris" on dev, which has "utc"',
            ],
        });
        expect(refresh).toMatchObject({
            steps: ['Set timezone to "paris" on This Mac, which has no value of it'],
        });
        expect(all).toMatchObject({
            steps: [
                'Forget the choice of timezone for every machine, "paris" so far',
                'Leave This Mac as it is, with no value',
                'Leave dev as it is, at "utc"',
                'Forget timezone on lab, which has "paris"',
            ],
        });
        expect(after).toStrictEqual(before);
    });
});
