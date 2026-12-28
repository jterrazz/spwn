import { settled } from '@spwn/test/double';

import { historyOf } from '../../../../../extension/bind.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import {
    admin,
    alarm,
    chores,
    greeting,
    machineOf,
    projectOf,
    refusedOf,
    shownDigest,
    words,
} from '../../../__tests__/machinefile/proofs.ts';
import { compose } from '../../../composition.ts';
import { applies, plan, record } from '../../../contract/documents.ts';
import { apply } from '../../../contract/machinefile.ts';

async function ground(file = 'greeting: hello\nwords: [a, b]\nchores: hi\n') {
    const project = await projectOf({ Machinefile: file });
    const dev = machineOf(
        'dev',
        compose(project.files, [greeting, words, chores, alarm, admin], undefined),
    );
    const ask = async (verb: string, ...args: string[]) =>
        await dev.command('machinefile', verb, '--on', 'dev', 'Machinefile', ...args);
    const read = async (...args: string[]) => {
        const [, answer] = await ask('plan', ...args);
        return strict(answer, plan);
    };
    const run = async (only: string, seen: string) =>
        await ask('apply', '--only', only, '--seen', seen, '--yes');
    return { ask, dev, project, read, run };
}

describe('picked', () => {
    afterEach(settled);

    test('only the exact row runs and enters the record', async () => {
        // Given - a plan with three keys and two steps for words
        const { dev, read, run } = await ground();
        const whole = await read();
        const one = await read('--only', 'words');

        // Then - only the exact row runs and enters the record
        expect(one.steps).toStrictEqual([
            { key: 'words', does: 'say a', run: 'say a' },
            { key: 'words', does: 'say b', run: 'say b' },
        ]);
        const another = await read('--only', 'chores');
        const all = await read('--only', 'words,chores,greeting');
        expect(new Set([whole.digest, one.digest, another.digest, all.digest]).size).toBe(4);
        const wrong = await run('words', whole.digest);
        const other = await run('words', another.digest);
        expect([wrong, other, dev.ran]).toStrictEqual([
            [2, '', `machinefile.plan-changed: ${whole.digest}`],
            [2, '', `machinefile.plan-changed: ${another.digest}`],
            [],
        ]);
        const [exit] = await run('words', one.digest);
        expect([exit, dev.ran]).toStrictEqual([0, ['say a', 'say b']]);
        const kept = await historyOf(record, background(), dev, applies);
        const after = await read();
        expect([
            kept.map((entry) => Object.keys(entry.keys)),
            after.steps.filter((step) => step.key !== 'words'),
        ]).toStrictEqual([[['words']], whole.steps.filter((step) => step.key !== 'words')]);
    });

    test('an omitted edit leaves the selected plan valid and keeps the old applied value', async () => {
        // Given - greeting was applied before words were picked
        const { dev, project, read, run } = await ground();
        const greetingPlan = await read('--only', 'greeting');
        const [first] = await run('greeting', greetingPlan.digest);
        expect(first).toBe(0);
        const picked = await read('--only', 'words');
        project.lay('Machinefile', 'greeting: there\nwords: [a, b]\nchores: hi\n');

        // Then - the same selection and row count allow only words to run
        const edited = await read('--only', 'words');
        expect(edited.digest).toBe(picked.digest);
        const [exit] = await run('words', picked.digest);
        expect(exit).toBe(0);
        expect(dev.ran).toStrictEqual(['say hello', 'say a', 'say b']);
        const kept = await historyOf(record, background(), dev, applies);
        expect(kept.at(-1)?.keys).toStrictEqual({ greeting: 'hello', words: ['a', 'b'] });
    });

    test('the picks and total are bound even with identical steps', async () => {
        // Given - the same two keys listed in opposite orders
        const { ask, read, run, project, dev } = await ground();
        const one = await read('--only', 'words');
        const pair = await read('--only', 'words,chores');
        const reverse = await read('--only', 'chores,words');

        // Then - the picks and total are bound even with identical steps
        expect(reverse.digest).not.toBe(pair.digest);
        const prompt = await ask('apply', '--only', 'words', '--seen', one.digest);
        expect(prompt[2]).toContain('1 of 3 rows');
        project.lay('Machinefile', 'words: [a, b]\nchores: hi\n');
        const failed = refusedOf(await run('words', one.digest));
        expect(failed).toBe(`machinefile.plan-changed: ${one.digest}`);
        const forged = one.digest.replace(/^3-/u, '2-');
        const refused = refusedOf(await run('words', forged));
        expect(refused).toBe(`machinefile.plan-changed: ${forged}`);
        expect(dev.ran).toStrictEqual([]);
    });

    test('an unseen selection gives the count and changed work invalidates its digest', async () => {
        // Given - the same selection and total with a different command
        const { read, run, project, dev } = await ground();
        const before = await read('--only', 'words');
        const preview = apply.confirm?.({
            machinefile: 'Machinefile',
            only: 'words',
            phase: '',
            remove: '',
            seen: null,
        });
        project.lay('Machinefile', 'words: [hi]\nchores: hi\ngreeting: hello\n');
        const failed = refusedOf(await run('words', before.digest));

        // Then - only the count is known at preview and the changed work cannot run
        expect(preview?.consequence).toContain('1 selected row');
        expect(failed).toBe(`machinefile.plan-changed: ${before.digest}`);
        expect(dev.ran).toStrictEqual([]);
    });

    test('a pattern or an empty entry cannot reach a key', async () => {
        // Given - selections with partial, missing and repeated names
        const { ask } = await ground();
        const failures = [];
        for (const only of ['word*', 'words,', 'words,words', 'words,greet']) {
            const failed = refusedOf(await ask('plan', '--only', only));
            failures.push(failed);
        }

        // Then - a pattern or an empty entry cannot reach a key
        expect(failures).toStrictEqual([
            'machinefile.no-row: word*',
            'machinefile.no-row: words,',
            'machinefile.no-row: words',
            'machinefile.no-row: greet',
        ]);
    });

    test('a missing prerequisite is named before even an independent step runs', async () => {
        // Given - an alarm that waits on chores
        const { read, run, dev } = await ground('alarm: [a]\nchores: hi\ngreeting: hello\n');
        const only = 'greeting,alarm';
        const picked = await read('--only', only);

        // Then - a missing prerequisite is named before even an independent step runs
        expect(picked.notices).toStrictEqual([{ key: 'alarm', says: 'alarm needs chores' }]);
        const result = await run(only, picked.digest);
        expect(result).toStrictEqual([2, '', 'machinefile.needs-row: alarm needs chores']);
        expect(dev.ran).toStrictEqual([]);
        const both = 'alarm,chores';
        const together = await read('--only', both);
        const [exit] = await run(both, together.digest);
        expect(exit).toBe(0);
        expect(dev.ran).toStrictEqual(['say hi', 'say done', 'say a']);
    });

    test('a picked removal still requires the name', async () => {
        // Given - a machine applying two words before their removal
        const { ask, read, run, dev, project } = await ground();
        const one = await read('--only', 'words');
        const [first] = await run('words', one.digest);

        // Then - a picked removal still requires the name
        expect(first).toBe(0);
        project.lay('Machinefile', 'words: []\ngreeting: hello\n');
        const args = ['--remove', '--only', 'words'];
        const preview = refusedOf(await ask('apply', ...args));
        const seen = shownDigest(preview);
        const mismatch = refusedOf(await ask('apply', ...args, '--seen', seen, '--confirm', 'lab'));
        expect(mismatch).toBe('confirmation.mismatch: lab, where the command acts on dev');
        expect(dev.ran).toStrictEqual(['say a', 'say b']);
        const [exit] = await ask('apply', ...args, '--seen', seen, '--confirm', 'dev');
        expect(exit).toBe(0);
        expect(dev.ran).toStrictEqual(['say a', 'say b', 'say unsaid-a', 'say unsaid-b']);
    });

    test('admin steps still need the root port', async () => {
        // Given - a machine without a root port
        const { read, run, dev } = await ground('admin: git\ngreeting: hello\n');
        const picked = await read('--only', 'admin');

        // Then - admin steps still need the root port
        expect(picked.steps.map((step) => step.root)).toStrictEqual([true, true]);
        const failed = refusedOf(await run('admin', picked.digest));
        expect(failed.startsWith('machinefile.root-refused:')).toBe(true);
        expect(dev.ran).toStrictEqual([]);
    });
});
