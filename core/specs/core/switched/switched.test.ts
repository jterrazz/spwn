import { example } from '@spwn/extensions/example';
import { settled } from '@spwn/test/double';

import { fleet, released } from '../__setup__/machines.ts';
import type { Fleet } from '../__setup__/machines.ts';

afterEach(settled);

// value: how the example, the one extension handed, stands on a machine and what decided it, or the refusal of the read.
async function stands(on: Fleet, machine: string): Promise<string> {
    const [exit, out, told] = await on.run('extensions', 'state', '--machine', machine);
    const found = /"from":"(?<from>\w+)","name":"example","state":"(?<state>\w+)"/u.exec(out);
    return exit === 0
        ? `${found?.groups?.state ?? 'none'} by ${found?.groups?.from ?? 'nothing'}`
        : (told.split(':')[0] ?? '');
}

// invariant: the choice made for a machine is its creation's: it holds while the machine is stopped, reaches no other,
// and one made again under the name, or one not made yet, finds none of it.
describe('switched', () => {
    afterEach(released);

    test('a choice holds on a stopped machine, and one made again under its name keeps none of it', async () => {
        // Given - dev and lab, stopped, and the image base
        const on = await fleet(
            [
                { name: 'dev', running: false, whole: true },
                { name: 'lab', running: false },
                { name: 'base', recorded: false, running: false, whole: true },
            ],
            { extensions: [example()], guests: { registry: 'base', resizes: true } },
        );

        // When - it is turned off on dev, stopped, then dev is deleted and made again
        const off = await on.run('extensions', 'off', 'example', '--machine', 'dev');
        const stopped = [await stands(on, 'dev'), await stands(on, 'lab')];
        await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        const gone = await stands(on, 'dev');
        const early = await on.run('extensions', 'off', 'example', '--machine', 'dev');
        const made = await on.run('machines', 'create', 'dev', '--image', 'base');
        const again = await stands(on, 'dev');

        // Then - it held while dev was stopped, on dev alone, and the new dev starts from the default
        expect([off[0], stopped, gone, early[0], made[0], again]).toStrictEqual([
            0,
            ['off by switch', 'on by default'],
            'extension.no-machine',
            2,
            0,
            'on by default',
        ]);
    });

    test('machines named as the scopes are machines: a choice for one is its own, and a choice for every machine is none of theirs', async () => {
        // Given - a machine named by each word a scope could be written with, dev made last
        const words = ['all', 'mac', 'default', 'host', 'switch', 'with-machines'];
        const on = await fleet(
            words.map((name) => ({ name, running: false })),
            { extensions: [example()] },
        );

        // When - it is turned off for the machine all, then for the machine mac, then on for every machine
        await on.run('extensions', 'off', 'example', '--machine', 'all');
        await on.run('extensions', 'off', 'example', '--machine', 'mac');
        const alone = await Promise.all(words.map(async (one) => await stands(on, one)));
        await on.run('extensions', 'on', 'example', '--all');
        const wide = await Promise.all(words.map(async (one) => await stands(on, one)));
        await on.run('extensions', 'unset', 'example', '--machine', 'all');
        const back = await stands(on, 'all');

        // Then - each choice reached its own machine alone, and the one of every machine left theirs standing
        const rest = (said: string): string[] => words.slice(2).map(() => said);
        expect([alone, wide, back]).toStrictEqual([
            ['off by switch', 'off by switch', ...rest('on by default')],
            ['off by switch', 'off by switch', ...rest('on by all')],
            'on by all',
        ]);
    });

    test('a machine made after a choice for every machine takes it, and one made again keeps none of its own', async () => {
        // Given - dev, stopped, turned on there over a choice off for every machine, and the image base
        const on = await fleet(
            [
                { name: 'dev', running: false, whole: true },
                { name: 'base', recorded: false, running: false, whole: true },
            ],
            { extensions: [example()], guests: { registry: 'base', resizes: true } },
        );
        await on.run('extensions', 'off', 'example', '--all');
        await on.run('extensions', 'on', 'example', '--machine', 'dev');
        const before = await stands(on, 'dev');

        // When - dev is deleted and made again under its name
        await on.run('machines', 'delete', 'dev', '--confirm', 'dev');
        await on.run('machines', 'create', 'dev', '--image', 'base');
        const after = await stands(on, 'dev');

        // Then - the choice of the first dev went with it, and the new one takes the choice for every machine
        expect([before, after]).toStrictEqual(['on by switch', 'off by all']);
    });

    test('a choice for every machine says the linked Mac it leaves out, planned and made', async () => {
        // Given - dev, and a Mac linked to this one under the name studio
        const linked = JSON.stringify({ kind: 'device-address', name: 'studio', target: 'studio' });
        const on = await fleet([{ name: 'dev', running: false }], {
            extensions: [example()],
            planted: [
                {
                    document: new TextEncoder().encode(linked),
                    key: 'studio',
                    store: 'device.addresses',
                },
            ],
        });

        // When - it is planned off for every machine, then turned off
        const planned = await on.run('extensions', 'off', 'example', '--all', '--plan');
        const made = await on.run('extensions', 'off', 'example', '--all');

        // Then - both name it as left out
        expect(planned[1]).toContain('studio: left out, a linked Mac keeps its own choices');
        expect(made[1]).toContain('"beyond":["studio"]');
    });

    test('a choice for every machine names This Mac on a Mac alone', async () => {
        // Given - the core on a Mac, and the core on another computer, each over dev
        const laid = [{ name: 'dev', running: false }];
        const mac = await fleet(laid, { extensions: [example()], mac: true });
        const other = await fleet(laid, { extensions: [example()] });

        // When - it is turned off for every machine on each
        const [, onMac] = await mac.run('extensions', 'off', 'example', '--all');
        const [, elsewhere] = await other.run('extensions', 'off', 'example', '--all');
        const machines = [onMac, elsewhere].map((said) =>
            [...said.matchAll(/"machine":"(?<name>[^"]+)"/gu)].map((one) => one.groups?.name),
        );

        // Then - This Mac first on the Mac, and dev alone elsewhere
        expect(machines).toStrictEqual([['This Mac', 'dev'], ['dev']]);
    });
});
