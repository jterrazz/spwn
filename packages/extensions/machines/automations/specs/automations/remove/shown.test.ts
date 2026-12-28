import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/test/double';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cleared, lay, mac, plist, runs } from '../../../__tests__/automations/ground.ts';
import type { Ground } from '../../../__tests__/automations/ground.ts';
import { automations } from '../../../extension.ts';

const label = 'com.example.backup';

// value: the removal of the backup as a face asks it on the wire, with what it was given back.
async function removed(here: Machine, word: Readonly<Record<string, unknown>>): Promise<string> {
    return await here.served({
        call: 'automations.remove',
        input: { label, machine: 'mac' },
        ...word,
    });
}

// value: the code a line answered, none when it did what it was asked, and the mark it carried.
function said(line: string): readonly [code: string, seen: string] {
    const code = /"code":"(?<code>[^"]*)"/u.exec(line)?.groups?.code ?? '';
    const seen = /"seen":"(?<seen>[^"]*)"/u.exec(line)?.groups?.seen ?? '';
    return [code, seen];
}

function fileOf(ground: Ground): string {
    return join(ground.agents(), `${label}.plist`);
}

describe('shown', () => {
    afterEach(settled);

    afterAll(cleared);

    test('another job under the label since the question asks again, and the label typed for that one removes it', async () => {
        // Given - the question of a removal, then a file that runs another program under the label
        const ground = mac();
        const here = ground.on();
        const [asked, seen] = said(await removed(here, {}));
        lay(fileOf(ground), plist('/usr/local/bin/mine'));

        // When - the label is typed for the job shown, then for the one there now
        const line = await removed(here, { seen, typed: label });
        const [code, now] = said(line);
        const kept = readFileSync(fileOf(ground), 'utf8').includes('/usr/local/bin/mine');
        const stopped = runs(here).some((one) => one.includes('bootout'));
        const [again] = said(await removed(here, { seen: now, typed: label }));

        // Then - the first stops nothing and says what runs now, the second removes
        expect([asked, code]).toStrictEqual(['confirmation.name-needed', 'confirmation.changed']);
        expect(line).toContain('which now runs /usr/local/bin/mine');
        expect([kept, stopped, now === seen]).toStrictEqual([true, false, false]);
        expect([again, existsSync(fileOf(ground))]).toStrictEqual(['', false]);
    });

    test('a job replaced since the plan of its removal is refused by the mark of that plan, and nothing stops', async () => {
        // Given - the plan of a removal, then a file that runs another program under the label
        const ground = mac();
        const here = ground.on();
        const [, seen] = said(await removed(here, { planned: true }));
        lay(fileOf(ground), plist('/usr/local/bin/another'));

        // When - the label is typed for the job planned, then for the one a new plan reads
        const [code] = said(await removed(here, { seen, typed: label }));
        const kept = readFileSync(fileOf(ground), 'utf8').includes('/usr/local/bin/another');
        const stopped = runs(here).some((one) => one.includes('bootout'));
        const [, now] = said(await removed(here, { planned: true }));
        const [again] = said(await removed(here, { seen: now, typed: label }));

        // Then - the first touches nothing, the second removes
        expect(seen).toMatch(/^[0-9a-f]{16}$/u);
        expect([code, kept, stopped]).toStrictEqual(['confirmation.changed', true, false]);
        expect([again, existsSync(fileOf(ground))]).toStrictEqual(['', false]);
    });

    test('the same job is removed by the label typed once, though it ran since the question', async () => {
        // Given - the question of a removal, then a run of the job
        const [ground, extension] = [mac(), automations()];
        const [, seen] = said(await removed(ground.on(extension), {}));
        ground.jobs[label] = { exit: 1, pid: 4242 };

        // When - the label is typed for the job shown
        const [code] = said(await removed(ground.on(extension), { seen, typed: label }));

        // Then - it is removed, and nothing is asked again
        expect([code, existsSync(fileOf(ground))]).toStrictEqual(['', false]);
    });

    test('a label typed with no mark, as a script does, removes the job that is there', async () => {
        // Given - the question of a removal, then another job under the label
        const ground = mac();
        const here = ground.on();
        await removed(here, {});
        lay(fileOf(ground), plist('/usr/local/bin/mine'));

        // When - the label is typed alone
        const [code] = said(await removed(here, { typed: label }));

        // Then - it is removed
        expect([code, existsSync(fileOf(ground))]).toStrictEqual(['', false]);
    });

    test('a job that could not be read says so, and once it can be, the label typed for that asks again', async () => {
        // Given - a Mac whose job manager does not answer
        const ground = mac();
        const here = ground.on();
        const { run } = here;
        Object.assign(here, {
            run: async (...asked: Parameters<typeof run>) =>
                asked[1] === 'launchctl'
                    ? await Promise.reject(new Error('no answer'))
                    : await run(...asked),
        });

        // When - the removal is asked, then the label typed once the job manager answers
        const line = await removed(here, {});
        const [code, seen] = said(line);
        Object.assign(here, { run });
        const again = await removed(here, { seen, typed: label });

        // Then - the question says what it could not read, and the label removes nothing before the job is shown
        expect([code, said(again)[0]]).toStrictEqual([
            'confirmation.name-needed',
            'confirmation.changed',
        ]);
        expect(line).toContain('Spwn could not read this job, so it cannot tell if it changes');
        expect([again.includes('which now runs'), existsSync(fileOf(ground))]).toStrictEqual([
            true,
            true,
        ]);
    });

    test('the mark tells nothing of what the file of the job holds, a secret among it', async () => {
        // Given - two Macs whose jobs under one label differ by what their files hold
        const [ground, second] = [mac(), mac()];
        lay(fileOf(second), plist('/usr/local/bin/backup-with-a-secret'));

        // When - the removal of each is asked
        const [, one] = said(await removed(ground.on(), {}));
        const [, other] = said(await removed(second.on(), {}));

        // Then - both have a mark, and it is the same: a reader learns nothing of either file from it
        expect(one).toMatch(/^[0-9a-f]{16}$/u);
        expect(other).toBe(one);
    });
});
