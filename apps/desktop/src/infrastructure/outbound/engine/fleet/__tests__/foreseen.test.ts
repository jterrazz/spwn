import { describe, expect, test } from 'vitest';

import { coveredOf, previewedOf } from '../foreseen.ts';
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
    coverable: true,
    unknown: [{ kind: 'held', key: '', says: 'what the image already holds' }],
};
const plan = { machine: 'lab', file, digest: '0123456789abcdef', steps: [step] };

async function foreseen(answer: object) {
    const engine = holding();
    const link = { timer: clock(), transport: engine.transport };
    const read = previewedOf(link, file);
    engine.of('machinefile.preview')[0]?.tell(line(answer));
    const told = await read;
    return {
        asked: engine.of('machinefile.preview')[0]?.input,
        defaults: told?.defaults,
        seen: told?.foreseen,
    };
}

const records = (run: string, key?: string) => ({
    does: 'record it',
    run,
    ...(key === undefined ? {} : { key }),
});

const bare = (says: string) => ({ kind: '', about: '', says });

async function covered(answer: object) {
    const engine = holding();
    const link = { timer: clock(), transport: engine.transport };
    const read = coveredOf(link, () => true)('lab', { digest: 'sha256:1', press: 'word' });
    engine.of('machinefile.covered')[0]?.tell(line(answer));
    return await read;
}

describe('foreseen', () => {
    test('a preview leaves its system to the engine, which reads the file and its image', async () => {
        // Given - a job read by the engine
        const named = await foreseen({ answer: answered });

        // Then - the window names no system, no version and no architecture of its own
        expect(named.asked).toStrictEqual({ machinefile: file });
        expect(named.seen).toMatchObject({
            coverable: true,
            digest: 'sha256:1',
            unknown: [{ kind: 'held', says: 'what the image already holds' }],
        });
    });

    test('the engine alone says whether one press may be offered', async () => {
        // Given - a sentence that sounds unreadable, beside each answer of the engine
        const unknown = [{ kind: 'held', key: '', says: 'the script of the image' }];
        const offered = await foreseen({ answer: { ...answered, unknown } });
        const refused = await foreseen({ answer: { ...answered, coverable: false } });

        // Then - no sentence is read to decide
        expect(offered.seen?.coverable).toBe(true);
        expect(refused.seen?.coverable).toBe(false);
    });

    test.each([
        ['an unknown call', { failure: { code: 'command.unknown', when: 'no such call' } }],
        ['another file', { answer: { ...answered, file: '@spwn/web' } }],
        ['a step without its command', { answer: { ...answered, steps: [{ does: 'x' }] } }],
        ['no word on one press', { answer: { ...answered, coverable: undefined } }],
        ['no digest', { answer: { ...answered, digest: '' } }],
    ])('%s gives no preview', async (_, answer) => {
        // Given - an answer that cannot be held to anything
        const { seen } = await foreseen(answer);

        // Then - none, rather than a part of one
        expect(seen).toBeUndefined();
    });

    test('what a press gives is read from the steps it covers', async () => {
        // Given - a file with a scope this window does not know and one under no key, and one that protects nothing
        const steps = [
            step,
            records('record scopes machines:fly ', 'spwn'),
            records('record scopes machines:manage '),
            records('record protected true ', 'protected'),
        ];
        const open = [records('record protected false ', 'protected')];
        const given = await foreseen({ answer: { ...answered, steps } });
        const none = await foreseen({ answer: { ...answered, steps: open } });

        // Then - both are kept, and only what is held true protects
        expect(given.seen?.gives).toStrictEqual({
            protection: true,
            scopes: ['machines:fly', 'machines:manage'],
        });
        expect(none.seen?.gives).toStrictEqual({ protection: false, scopes: [] });
    });

    test.each([
        ['a scope with no name', records('record scopes ', 'spwn')],
        ['a protection neither held nor lifted', records('record protected maybe', 'protected')],
        ['a record of something else', records('record owner lab ')],
        ['a scope given by another command', records('sh grant', 'spwn')],
        ['a protection given by another command', records('sh guard', 'protected')],
    ])('%s gives no preview, for no press may cover it unsaid', async (_, gift) => {
        // Given - a step that gives something in words that cannot be read
        const { seen } = await foreseen({ answer: { ...answered, steps: [step, gift] } });

        // Then - there is nothing to press for
        expect(seen).toBeUndefined();
    });

    test('the image and the size are those the same answer writes', async () => {
        // Given - a preview with its values
        const values = [
            { key: 'image', value: '@spwn/debian', from: file },
            { key: 'size', value: { cpus: 2, memory: '4G' }, from: file },
        ];
        const { defaults } = await foreseen({ answer: { ...answered, values } });

        // Then - no other read is needed for them
        expect(defaults).toStrictEqual({ cpus: '2', image: 'debian', memory: '4G' });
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

    test('a difference keeps its kind only beside the sentence it repeats', async () => {
        // Given - one row in its place, one that repeats another sentence, and an engine with no rows
        const row = { kind: 'source', key: '', about: '@spwn/setup', says: 'edited' };
        const base = { machine: 'lab', preview: 'sha256:1', absent: [], plan, covered: false };
        const differences = ['edited', 'moved'];
        const told = await covered({ answer: { ...base, differences, changes: [row, row] } });
        const older = await covered({ answer: { ...base, differences } });

        // Then - no sentence is lost, and none is given a kind that is not its own
        expect(told.differences).toStrictEqual([
            { kind: 'source', about: '@spwn/setup', says: 'edited' },
            bare('moved'),
        ]);
        expect(older.differences).toStrictEqual(differences.map(bare));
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
