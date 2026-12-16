import { settled } from '@spwn/test/double';

import { historyOf } from '../../../../../extension/bind.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { compose } from '../../../composition.ts';
import { applies, plan, record } from '../../../contract/documents.ts';
import { admin, alarm, chores, greeting, machineOf, projectOf, shownDigest, words } from '../__setup__/proofs.ts';

async function ground(file = 'greeting: hello\nwords: [a, b]\nchores: hi\n') {
    const project = await projectOf({ Machinefile: file });
    const dev = machineOf('dev', compose(project.files, [greeting, words, chores, alarm, admin], undefined));
    const ask = async (verb: string, ...args: string[]) =>
        await dev.command('machinefile', verb, '--on', 'dev', 'Machinefile', ...args);
    const read = async (...args: string[]) => strict((await ask('plan', ...args))[1], plan);
    const run = async (only: string, seen: string) => await ask('apply', '--only', only, '--seen', seen, '--yes');
    return { ask, dev, project, read, run };
}

describe('picked rows', () => {
    afterEach(settled);

    test('only the exact row runs and enters the record', async () => {
        const { dev, read, run } = await ground();
        const whole = await read();
        const one = await read('--only', 'words');
        expect(one.steps).toStrictEqual([
            { key: 'words', does: 'say a', run: 'say a' },
            { key: 'words', does: 'say b', run: 'say b' },
        ]);
        const another = await read('--only', 'chores');
        const all = await read('--only', 'words,chores,greeting');
        expect(new Set([whole.digest, one.digest, another.digest, all.digest]).size).toBe(4);
        for (const seen of [whole.digest, another.digest]) {
            expect(await run('words', seen)).toStrictEqual([2, '', 'machinefile.plan-changed: ' + seen]);
        }
        expect(dev.ran).toStrictEqual([]);
        expect((await run('words', one.digest))[0]).toBe(0);
        expect(dev.ran).toStrictEqual(['say a', 'say b']);
        const kept = await historyOf(record, background(), dev, applies);
        expect(kept.map((entry) => Object.keys(entry.keys))).toStrictEqual([['words']]);
        expect((await read()).steps.filter((step) => step.key !== 'words')).toStrictEqual(
            whole.steps.filter((step) => step.key !== 'words'),
        );
    });

    test('the picks and total are bound even with identical steps', async () => {
        const { ask, read, run, project, dev } = await ground();
        const one = await read('--only', 'words');
        const pair = await read('--only', 'words,chores');
        expect((await read('--only', 'chores,words')).digest).not.toBe(pair.digest);
        const prompt = await ask('apply', '--only', 'words', '--seen', one.digest);
        expect(prompt[2]).toContain('1 of 3 rows');
        project.lay('Machinefile', 'words: [a, b]\nchores: hi\n');
        expect((await run('words', one.digest))[2]).toBe('machinefile.plan-changed: ' + one.digest);
        expect(dev.ran).toStrictEqual([]);
    });

    test('a pattern or an empty entry cannot reach a key', async () => {
        const { ask } = await ground();
        for (const only of ['word*', 'words,', 'words,words', 'words,greet']) {
            expect((await ask('plan', '--only', only))[2]).toStartWith('machinefile.no-row:');
        }
    });

    test('a missing prerequisite is named before even an independent step runs', async () => {
        const { read, run, dev } = await ground('alarm: [a]\nchores: hi\ngreeting: hello\n');
        const only = 'greeting,alarm';
        const picked = await read('--only', only);
        expect(picked.notices).toStrictEqual([{ key: 'alarm', says: 'alarm needs chores' }]);
        expect(await run(only, picked.digest)).toStrictEqual([2, '', 'machinefile.needs-row: alarm needs chores']);
        expect(dev.ran).toStrictEqual([]);
        const both = 'alarm,chores';
        expect((await run(both, (await read('--only', both)).digest))[0]).toBe(0);
        expect(dev.ran).toStrictEqual(['say hi', 'say done', 'say a']);
    });

    test('a picked removal still requires the name', async () => {
        const { ask, read, run, dev, project } = await ground();
        expect((await run('words', (await read('--only', 'words')).digest))[0]).toBe(0);
        project.lay('Machinefile', 'words: []\ngreeting: hello\n');
        const args = ['--remove', '--only', 'words'];
        const seen = shownDigest((await ask('apply', ...args))[2]);
        expect((await ask('apply', ...args, '--seen', seen, '--confirm', 'lab'))[2]).toBe(
            'confirmation.mismatch: lab, where the command acts on dev',
        );
        expect(dev.ran).toStrictEqual(['say a', 'say b']);
        expect((await ask('apply', ...args, '--seen', seen, '--confirm', 'dev'))[0]).toBe(0);
        expect(dev.ran).toStrictEqual(['say a', 'say b', 'say unsaid-a', 'say unsaid-b']);
    });

    test('admin steps still need the root port', async () => {
        const { read, run, dev } = await ground('admin: git\ngreeting: hello\n');
        const picked = await read('--only', 'admin');
        expect(picked.steps.map((step) => step.root)).toStrictEqual([true, true]);
        expect((await run('admin', picked.digest))[2]).toStartWith('machinefile.root-refused:');
        expect(dev.ran).toStrictEqual([]);
    });
});
