import { newMachine } from '../../../../../engine/specs/extensiontest/__setup__/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { fleet, seen } from './__setup__/fleet.ts';

async function equal(): Promise<void> {
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'wallpaper', 'blue', '--all');
    await dev.command('settings', 'set', 'wallpaper', 'blue', '--on', 'dev');
    const before = [...dev.ran];
    const args = ['settings', 'unset', 'wallpaper', '--on', 'dev'];
    const question = await dev.command(...args);
    const answer = await dev.command(...args, '--yes', '--seen', seen(question[2]));
    const after = [...dev.ran];
    await mac.command('settings', 'set', 'wallpaper', 'red', '--all');
    const later = await values.get('dev', 'wallpaper');
    expect(before).toStrictEqual(['paint blue', 'paint blue']);
    expect([answer[0], after, later, dev.ran]).toStrictEqual([
        0,
        before,
        ['red', true],
        [...before, 'paint red'],
    ]);
}

async function different(): Promise<void> {
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'wallpaper', 'blue', '--all');
    await dev.command('settings', 'set', 'wallpaper', 'red', '--on', 'dev');
    const args = ['settings', 'unset', 'wallpaper', '--on', 'dev'];
    const question = await dev.command(...args);
    const answer = await dev.command(...args, '--yes', '--seen', seen(question[2]));
    const result = await values.get('dev', 'wallpaper');
    expect(question[2]).toContain('inherit wallpaper = "blue" on dev');
    expect([answer[0], result, dev.ran]).toStrictEqual([
        0,
        ['blue', true],
        ['paint blue', 'paint red', 'paint blue'],
    ]);
}

async function terminals(): Promise<void> {
    const { mac, part, files, memory, values } = fleet();
    const other = newMachine('This Mac', part);
    const args = ['settings', 'unset', 'timezone', '--all'];
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    files.set('dev', '{"timezone":"paris"}');
    const a = await mac.command(...args);
    files.clear();
    const b = await other.command(...args);
    const before = await memory.all(background());
    const writes: string[] = [];
    const put = memory.put.bind(memory);
    const remove = memory.delete.bind(memory);
    Object.assign(memory,{
        put:async (...input: Parameters<typeof put>)=>{writes.push(input[2]);await put(...input);},
        delete:async (...input: Parameters<typeof remove>)=>{writes.push(input[2]);await remove(...input);},
    });
    const { unset, set } = values;
    Object.assign(values, {
        unset: async (...input: Parameters<typeof unset>) => {
            writes.push(input[0]);
            await unset(...input);
        },
        set: async (...input: Parameters<typeof set>) => {
            writes.push(input[0]);
            await set(...input);
        },
    });
    const answer = await mac.command(...args, '--yes', '--seen', seen(a[2]));
    const after = await memory.all(background());
    const retained = await values.get('dev', 'timezone');
    expect([a[2].includes('dev'), b[2].includes('dev')]).toStrictEqual([false,true]);
    expect(seen(a[2])).not.toBe(seen(b[2]));
    expect(answer[2]).toContain('confirmation.needed');
    expect(seen(answer[2])).toBe(seen(b[2]));
    expect([after, writes, retained]).toStrictEqual([before, [], ['utc', true]]);
}

async function direct(): Promise<void> {
    const { mac, memory } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const before = await memory.all(background());
    const question = await mac.command('settings', 'unset', 'timezone', '--all', '--yes');
    const after = await memory.all(background());
    expect(question[2]).toContain('confirmation.needed');
    expect(seen(question[2])).not.toBe('missing');
    expect(after).toStrictEqual(before);
}

async function staleValue(): Promise<void> {
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await dev.command('settings', 'set', 'timezone', 'paris', '--on', 'dev');
    const args = ['settings', 'unset', 'timezone', '--on', 'dev'];
    const question = await dev.command(...args);
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const answer = await dev.command(...args, '--yes', '--seen', seen(question[2]));
    const after = await values.get('dev', 'timezone');
    expect(answer[2]).toContain('confirmation.needed');
    expect(seen(question[2])).not.toBe(seen(answer[2]));
    expect(after).toStrictEqual(['paris', true]);
}

describe('review', () => {
    test('an equal fallback changes ownership without running an effect', equal);

    test('a different fallback applies exactly the inherited value shown', different);

    test('terminal B cannot widen the digest shown to terminal A', terminals);

    test('a direct yes first shows the plan', direct);

    test('a local reply cannot approve another fallback value', staleValue);
});
