import { readFileSync } from 'node:fs';

import { planning, told } from '../../../../../kernel/call/call.ts';
import type { Meta } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import type { Mac } from '../../../__tests__/vault/mac.ts';
import { ask, asked, must, newMac } from '../../../__tests__/vault/mac.ts';
import { absent, declined } from '../../../composition.ts';

// value: words that said, before a build handed a value, that none did.
const former = /no build of Spwn hands|is a record|hands? nothing/iu;

const here = given(background());
const planned = planning(here);

const grant = { secret: 'token', to: 'dev' };

function metaOf(mac: Mac, name: string): Meta {
    const found = mac.vault.calls.find((one) => one.meta().name === name);
    if (found === undefined) {
        throw new Error(`no call ${name}`);
    }
    return found.meta();
}

// value: every word a call declares, which the help, the reference and the skill print as they are.
function wordsOf(meta: Meta): string {
    const inputs = meta.inputs.map((one) => one.help);
    const failures = meta.errors.map((mode) => `${mode.when} ${mode.repair}`);
    return [meta.summary, ...inputs, ...failures].join('\n');
}

async function granting(): Promise<Mac> {
    const mac = newMac();
    mac.machines = ['dev'];
    await must(mac, 'vault.add', { name: 'token' });
    return mac;
}

describe('told', () => {
    test('every place a person reads of a grant says that the machine holds the value, and where or until when', async () => {
        // Given - a secret, and a machine of this Mac that runs
        const mac = await granting();

        // When - the help, the plan, the sheet, the answer and the list are read
        const { summary } = metaOf(mac, 'vault.grant');
        const plan = await ask(mac.vault.calls, planned, 'vault.grant', grant);
        const answered = await must(mac, 'vault.grant', grant);
        const again = await asked(mac, 'vault.grant', grant);

        // Then - each says it in its words
        expect(plan.out).toStrictEqual({
            steps: [
                'ask you at this Mac to approve dev for token',
                'write your approval in the book of the vault',
                'as root in dev, make the folder /run/spwn-next in the memory of the machine, for its user admin alone, now, and each time Spwn starts it',
                'write the value in the memory of dev, in /run/spwn-next/token, now, and each time Spwn starts it',
            ],
            writes: [],
        });
        expect(mac.presence.asked).toStrictEqual([
            'put the secret token in the memory of the machine dev, now and each time Spwn starts it, until you revoke it',
        ]);
        expect(summary).toContain('holds the value in its memory');
        expect(JSON.stringify(answered)).toContain('dev holds it in its memory now');
        expect(held(again.error)?.mode.when).toContain('each time Spwn starts it');
    });

    test('no word of the vault still says that nothing is handed, and a refusal says no approval was recorded', async () => {
        // Given - a secret, and an owner who declines, then cannot be asked
        const mac = await granting();
        const manifest = readFileSync(new URL('../../../brick.yaml', import.meta.url), 'utf8');

        // When - each refusal and every help is read
        const refusals: string[] = [];
        for (const answer of [declined, absent]) {
            mac.presence.answer = answer;
            const { error } = await asked(mac, 'vault.grant', grant);
            refusals.push(held(error)?.mode.when ?? '');
        }
        const all = mac.vault.calls.map((one) => wordsOf(one.meta()));

        // Then - both say nothing was recorded, and no page keeps the former words
        expect(refusals.map((one) => one.includes('no approval was recorded'))).toStrictEqual([
            true,
            true,
        ]);
        expect([...refusals, ...all, manifest].filter((one) => former.test(one))).toStrictEqual([]);
    });

    test('the sign-in no build reads is kept out of what a person is told, and is still refused when it is typed', async () => {
        // Given - the vault of this Mac
        const mac = newMac();

        // When - what a person is told of its inputs is read, and the flag is sent all the same
        const names = told(metaOf(mac, 'vault.add').inputs).map((one) => one.name);
        const sent = await asked(mac, 'vault.add', { 'from-sign-in': 'gitlab', name: 'token' });

        // Then - it is said nowhere, and refused by its own words
        expect([names, sent.error?.message]).toStrictEqual([
            ['name', 'kind'],
            'vault.no-sign-in: gitlab',
        ]);
    });
});
