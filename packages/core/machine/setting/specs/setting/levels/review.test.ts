import { newMachine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { confirmed, fleet, seen } from '../../../__tests__/setting/fleet.ts';
import { atHome } from '../../../__tests__/setting/proofs.ts';

async function equal(): Promise<void> {
    // Given - a guest override matches the shared wallpaper
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'wallpaper', 'blue', '--all');
    await dev.command('settings', 'set', 'wallpaper', 'blue', '--on', 'dev');
    const before = [...dev.ran];

    // When - review and remove the matching override, then change the shared wallpaper
    const args = ['settings', 'unset', 'wallpaper', '--on', 'dev'];
    const question = await dev.command(...args);
    const answer = await dev.command(...args, '--yes', '--seen', seen(question[2]));
    const after = [...dev.ran];
    await mac.command('settings', 'set', 'wallpaper', 'red', '--all');
    const later = await values.get('dev', 'wallpaper');

    // Then - the guest resumes inheritance without repainting and follows the next change
    expect(before).toStrictEqual([
        atHome('paint', 'blue').join(' '),
        atHome('paint', 'blue').join(' '),
    ]);
    expect([answer[0], after, later, dev.ran]).toStrictEqual([
        0,
        before,
        ['red', true],
        [...before, atHome('paint', 'red').join(' ')],
    ]);
}

async function different(): Promise<void> {
    // Given - a guest override differs from the shared wallpaper
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'wallpaper', 'blue', '--all');
    await dev.command('settings', 'set', 'wallpaper', 'red', '--on', 'dev');
    const args = ['settings', 'unset', 'wallpaper', '--on', 'dev'];

    // When - read the removal plan and approve its digest
    const question = await dev.command(...args);
    const answer = await dev.command(...args, '--yes', '--seen', seen(question[2]));
    const result = await values.get('dev', 'wallpaper');

    // Then - the guest applies exactly the fallback named in the review
    expect(question[2]).toContain('inherit wallpaper = "blue" on dev');
    expect([answer[0], result, dev.ran]).toStrictEqual([
        0,
        ['blue', true],
        [
            atHome('paint', 'blue').join(' '),
            atHome('paint', 'red').join(' '),
            atHome('paint', 'blue').join(' '),
        ],
    ]);
}

async function terminals(): Promise<void> {
    // Given - two terminals share a fleet with a guest protected by its Machinefile
    const { mac, part, files, memory, values } = fleet();
    const other = newMachine('This Mac', part);
    const args = ['settings', 'unset', 'timezone', '--all'];
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    files.set('dev', '{"timezone":"paris"}');

    // When - review from both terminals as the scope changes and submit the earlier digest
    const a = await mac.command(...args);
    files.clear();
    const b = await other.command(...args);
    const before = await memory.all(background());
    const writes: string[] = [];
    const put = memory.put.bind(memory);
    const remove = memory.delete.bind(memory);
    Object.assign(memory, {
        put: async (...input: Parameters<typeof put>) => {
            writes.push(input[2]);
            await put(...input);
        },
        delete: async (...input: Parameters<typeof remove>) => {
            writes.push(input[2]);
            await remove(...input);
        },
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

    // Then - the first review cannot cover the wider change and the old values remain
    expect([a[2].includes('dev'), b[2].includes('dev')]).toStrictEqual([false, true]);
    expect(seen(a[2])).not.toBe(seen(b[2]));
    expect(answer[2]).toContain('confirmation.needed');
    expect(seen(answer[2])).toBe(seen(b[2]));
    expect([after, writes, retained]).toStrictEqual([before, [], ['utc', true]]);
}

async function direct(): Promise<void> {
    // Given - a shared choice has no outstanding review
    const { mac, memory } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const before = await memory.all(background());

    // When - request removal with yes alone
    const question = await mac.command('settings', 'unset', 'timezone', '--all', '--yes');
    const after = await memory.all(background());

    // Then - the command returns a plan and a digest without changing the saved choice
    expect(question[2]).toContain('confirmation.needed');
    expect(seen(question[2])).not.toBe('missing');
    expect(after).toStrictEqual(before);
}

async function staleValue(): Promise<void> {
    // Given - a guest override and a shared fallback that can still change
    const { mac, dev, values } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await dev.command('settings', 'set', 'timezone', 'paris', '--on', 'dev');
    const args = ['settings', 'unset', 'timezone', '--on', 'dev'];

    // When - read the plan, change the fallback and confirm with the old digest
    const question = await dev.command(...args);
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const answer = await dev.command(...args, '--yes', '--seen', seen(question[2]));
    const after = await values.get('dev', 'timezone');

    // Then - the new plan has a different digest and the guest keeps its override
    expect(answer[2]).toContain('confirmation.needed');
    expect(seen(question[2])).not.toBe(seen(answer[2]));
    expect(after).toStrictEqual(['paris', true]);
}

async function staleShared(): Promise<void> {
    // Given - a shared choice that another caller can change before approval
    const { mac, dev, memory } = fleet();
    const args = ['settings', 'unset', 'timezone', '--with-machines'];
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    await mac.command('settings', 'set', 'timezone', 'paris', '--with-machines');

    // When - request removal, alter the choice and reuse the earlier review
    const initial = await mac.command(...args);
    await mac.command('settings', 'set', 'timezone', 'paris', '--all');
    const updated = await mac.command(...args, '--yes', '--seen', seen(initial[2]));
    await dev.command('settings', 'set', 'timezone', 'paris', '--on', 'dev');
    const before = await memory.all(background());
    const changed = await mac.command(...args, '--yes', '--seen', seen(updated[2]));
    const unsigned = await mac.command(...args, '--seen', seen(changed[2]));
    const after = await memory.all(background());

    // Then - a changed value or owner invalidates the review and no stale request changes storage
    expect(
        [updated[2], changed[2], unsigned[2]].map((text) => text.includes('confirmation.needed')),
    ).toStrictEqual([true, true, true]);
    expect(seen(updated[2])).not.toBe(seen(changed[2]));
    expect(after).toStrictEqual(before);
}

// value: a level change overtaken by the apply of a Machinefile, once it has reviewed dev and before it writes there.
async function overtaken(level: 'local' | 'shared'): Promise<void> {
    // Given - a reviewed removal and another writer targeting the same setting
    const { mac, dev, part, values, memory } = fleet();
    await mac.command('settings', 'set', 'timezone', 'utc', '--all');
    const local = level === 'local';
    if (local) {
        await dev.command('settings', 'set', 'timezone', 'paris', '--on', 'dev');
    }

    // When - interleave the second write with the approved removal
    const [wanted, gone] = local ? ['{}', ['timezone']] : ['{"timezone":"paris"}', []];
    const plan = await part.keys?.[0]?.prepare?.(background(), dev, wanted, gone);
    const put = memory.put.bind(memory);
    let landed = false;
    Object.assign(memory, {
        put: async (...input: Parameters<typeof put>) => {
            if (!landed && input[2] === 'intent:timezone/dev') {
                landed = true;
                await plan?.carry?.(
                    background(),
                    async () => await Promise.reject(new Error('no root')),
                );
            }
            await put(...input);
        },
    });
    const answer = local
        ? await confirmed(dev, 'timezone', '--on', 'dev')
        : await confirmed(mac, 'timezone', '--all');
    const after = await values.get('dev', 'timezone');

    // Then - the stale request reports the intervening change and preserves its result
    expect(landed).toBe(true);
    expect(answer[local ? 2 : 1]).toContain('settings.not-applied');
    expect(after).toStrictEqual(local ? ['', false] : ['paris', true]);
}

describe('review', () => {
    test(
        'a shared review binds both values and equal override ownership and still needs yes',
        staleShared,
    );

    test('an equal fallback changes ownership without running an effect', equal);

    test('a different fallback applies exactly the inherited value shown', different);

    test('terminal B cannot widen the digest shown to terminal A', terminals);

    test('a direct yes first shows the plan', direct);

    test.each(['local', 'shared'] as const)(
        'a %s removal refuses a value changed since its review',
        overtaken,
    );

    test('a local reply cannot approve another fallback value', staleValue);
});
