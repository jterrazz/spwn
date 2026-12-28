import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import { bench, installing, recordOf, simulates } from '../../../__tests__/plugin/bench.ts';
import type { Bench } from '../../../__tests__/plugin/bench.ts';

const context = background();
const removing = ['plugins', 'remove', '--on', 'dev', 'tool'];

async function installed(): Promise<Bench> {
    const benched = bench();
    simulates(benched.dev, 'tool');
    await benched.dev.command(...installing('tool'));
    await benched.shelf.aged(context);
    return benched;
}

// value: what a person is told to do next when the call is asked with no word; nothing when it is not refused.
async function advised(part: Extension, dev: Machine, asked: Readonly<Record<string, string>>) {
    const handler = (part.calls ?? [])
        .map((bound) => bound(dev))
        .find((one) => one.meta().name === 'plugins.remove');
    try {
        await handler?.invoke(background(), JSON.stringify(asked));
        return '';
    } catch (error) {
        return from(error).repair;
    }
}

// value: the words of the command a refusal gives, less the name of the program.
function pastedFrom(advice: string): readonly string[] {
    const line = /then run `(?<line>[^`]+)`/u.exec(advice)?.groups?.line ?? '';
    const [first, ...words] = line.split(' ');
    expect(first).toBe(program);
    return words;
}

describe('commanded', () => {
    afterEach(settled);

    test('a removal asked bare is refused once, by the command that carries it out', async () => {
        // Given - tool installed on dev
        const { dev, part, shelf } = await installed();

        // When - its removal is asked bare, then as the refusal says it
        const [exit] = await dev.command(...removing);
        const kept = await recordOf(shelf, context, 'tool');
        const words = pastedFrom(await advised(part, dev, { plugin: 'tool' }));
        const [done, , said] = await dev.command(...words);

        // Then - the refusal asked both proofs at once, changed nothing, and its command removes the plugin
        expect([exit === 0, kept?.plugin]).toStrictEqual([false, 'tool']);
        expect(words).toContain('--seen');
        expect(words.slice(-2)).toStrictEqual(['--confirm', 'tool']);
        expect([done, said]).toStrictEqual([0, '']);
        const gone = await recordOf(shelf, context, 'tool');
        expect(gone).toBeUndefined();
    });

    test('each proof alone still removes nothing it does not match', async () => {
        // Given - the command a bare removal is answered by
        const { dev, part, shelf } = await installed();
        const words = pastedFrom(await advised(part, dev, { plugin: 'tool' }));
        const seen = words[words.indexOf('--seen') + 1] ?? '';

        // When - the digest is given with no name, and the name with another digest
        const unnamed = await dev.command(...removing, '--seen', seen);
        const other = await dev.command(
            ...removing,
            '--seen',
            '0'.repeat(seen.length),
            '--confirm',
            'tool',
        );

        // Then - both are refused, and the record stays
        expect([unnamed[0] === 0, other[0] === 0]).toStrictEqual([false, false]);
        const kept = await recordOf(shelf, context, 'tool');
        expect(kept?.plugin).toBe('tool');
    });
});
