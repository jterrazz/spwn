import { settled } from '@spwn/test/double';

import type { Machine } from '../../../../../engine/__tests__/extensiontest/machine.adapter.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { program } from '../../../../../kernel/configuration/place.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import {
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';

const applying = ['machinefile', 'apply', '--on', 'dev', 'Machinefile'];
const bare = { machinefile: 'Machinefile', remove: 'true' };

// value: dev after an apply of two words, its file listing one of them since.
async function applied() {
    const project = await projectOf({ Machinefile: 'words: [hello, there]\n' });
    const part = compose(project.files, [words], undefined);
    const dev = machineOf('dev', part);
    const shown = refusedOf(await dev.command(...applying, '--yes'));
    await dev.command(...applying, '--yes', '--seen', shownDigest(shown));
    project.lay('Machinefile', 'words: [hello]\n');
    return { before: dev.ran.length, dev, part };
}

// value: what a person is told to do next when the call is asked with no word; nothing when it is not refused.
async function advised(part: Extension, dev: Machine, asked: Readonly<Record<string, string>>) {
    const handler = (part.calls ?? [])
        .map((bound) => bound(dev))
        .find((one) => one.meta().name === 'machinefile.apply');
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
    const [first, ...rest] = line.split(' ');
    expect(first).toBe(program);
    return rest;
}

describe('taking', () => {
    afterEach(settled);

    test('an apply that takes back, asked bare, is refused once, by the command that carries it out', async () => {
        // Given - a machine with one word to take back
        const { before, dev, part } = await applied();

        // When - the apply is asked bare, then as the refusal says it
        const [exit] = await dev.command(...applying, '--remove');
        const untouched = dev.ran.length - before;
        const asked = pastedFrom(await advised(part, dev, bare));
        const [done, , said] = await dev.command(...asked);

        // Then - the refusal asked both proofs at once and ran nothing, and its command takes the word back
        expect([exit === 0, untouched]).toStrictEqual([false, 0]);
        expect(asked).toContain('--seen');
        expect(asked.slice(-2)).toStrictEqual(['--confirm', 'dev']);
        expect([done, said]).toStrictEqual([0, '']);
        expect(dev.ran.slice(before)).toContain('say unsaid-there');
    });

    test('what narrows the apply is kept in the command', async () => {
        // Given - a machine with one word to take back
        const { dev, part } = await applied();

        // When - the apply of one key alone is asked bare
        const advice = await advised(part, dev, { ...bare, only: 'words' });

        // Then - the command names that key
        expect(pastedFrom(advice).join(' ')).toContain(
            'machinefile apply Machinefile --on dev --only words --remove --seen ',
        );
    });

    test('each proof alone still takes nothing back', async () => {
        // Given - the command a bare apply is answered by
        const { before, dev, part } = await applied();
        const asked = pastedFrom(await advised(part, dev, bare));
        const seen = asked[asked.indexOf('--seen') + 1] ?? '';

        // When - the digest is given with no name, the name with no digest, and the name with another digest
        const alone = [
            await dev.command(...applying, '--remove', '--seen', seen),
            await dev.command(...applying, '--remove', '--confirm', 'dev'),
            await dev.command(
                ...applying,
                '--remove',
                '--seen',
                '0'.repeat(seen.length),
                '--confirm',
                'dev',
            ),
        ];

        // Then - each is refused, and nothing ran
        expect(alone.map(([exit]) => exit === 0)).toStrictEqual([false, false, false]);
        expect(dev.ran.slice(before)).toStrictEqual([]);
    });
});
