import { describe, expect, test } from 'vitest';

import { coveredOf, foreseenOf } from '../foreseen.ts';
import { clock, holding, line } from './bench.ts';

const file = '@spwn/developer';
const plugin = {
    name: '@spwn/setup',
    packages: [{ name: 'setup', version: 'chosen at install' }],
    admin: true,
    fetches: ['https://tools.example'],
};
const step = { key: 'plugins', does: 'run setup', run: 'sh setup', root: true };
const answered = {
    file,
    digest: 'sha256:1',
    plugins: [plugin],
    steps: [step],
    unknown: [{ key: '', says: 'what the image already holds' }],
};
const plan = { machine: 'lab', file, digest: '0123456789abcdef', steps: [step] };

async function foreseen(answer: object, image = 'ubuntu-24.04') {
    const engine = holding();
    const link = { timer: clock(), transport: engine.transport };
    const read = foreseenOf(link, file, image);
    engine.of('machinefile.preview')[0]?.tell(line(answer));
    return { asked: engine.of('machinefile.preview')[0]?.input, seen: await read };
}

async function covered(answer: object) {
    const engine = holding();
    const link = { timer: clock(), transport: engine.transport };
    const read = coveredOf(link, () => true)('lab', { digest: 'sha256:1', press: 'word' });
    engine.of('machinefile.covered')[0]?.tell(line(answer));
    return await read;
}

describe('foreseen', () => {
    test('a preview is asked for the system its image names, and nothing is guessed', async () => {
        // Given - an image named with its release, then one that says nothing of its system
        const named = await foreseen({ answer: answered });
        const unnamed = await foreseen({ answer: answered }, 'workbench');

        // Then - no architecture is made up
        expect(named.asked).toStrictEqual({
            machinefile: file,
            release: '24.04',
            system: 'ubuntu',
        });
        expect(unnamed.asked).toStrictEqual({ machinefile: file, system: 'linux' });
        expect(named.seen).toMatchObject({
            blocks: false,
            digest: 'sha256:1',
            unknown: ['what the image already holds'],
        });
    });

    test.each([
        ['a key', { key: 'accounts', says: 'the sign-ins' }],
        ['a served script', { key: '', says: 'the script https://tools.example serves' }],
        ['a command', { key: '', says: 'what the command mise writes' }],
    ])('%s nobody could read blocks one press', async (_, row) => {
        // Given - one row of what is unknown
        const { seen } = await foreseen({ answer: { ...answered, unknown: [row] } });

        // Then - the owner is asked once the computer exists
        expect(seen?.blocks).toBe(true);
    });

    test.each([
        ['an older engine', { failure: { code: 'command.unknown', when: 'no such call' } }],
        ['another file', { answer: { ...answered, file: '@spwn/web' } }],
        ['a step without its command', { answer: { ...answered, steps: [{ does: 'x' }] } }],
        ['no digest', { answer: { ...answered, digest: '' } }],
    ])('%s gives no preview', async (_, answer) => {
        // Given - an answer that cannot be held to anything
        const { seen } = await foreseen(answer);

        // Then - none, rather than a part of one
        expect(seen).toBeUndefined();
    });

    test('a plan is covered only when the engine says so with no difference', async () => {
        // Given - the two answers, and one that contradicts itself
        const base = { machine: 'lab', preview: 'sha256:1', absent: [], plan };
        const same = await covered({ answer: { ...base, covered: true, differences: [] } });
        const odd = await covered({ answer: { ...base, covered: true, differences: ['x'] } });

        // Then - with the plan an apply would run
        expect(same).toMatchObject({ covered: true, plan: { digest: plan.digest } });
        expect(odd.covered).toBe(false);
    });

    test.each([
        ['another computer', { machine: 'other', preview: 'sha256:1' }],
        ['another preview', { machine: 'lab', preview: 'sha256:2' }],
    ])('an answer for %s is refused', async (_, of) => {
        // Given - a comparison of something else
        const read = covered({ answer: { ...of, covered: true, differences: [], plan } });

        // Then - never taken for this press
        await expect(read).rejects.toThrow('Spwn could not compare the plan with what you saw.');
    });
});
