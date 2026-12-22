import { readFileSync } from 'node:fs';

import { planning, told } from '../../../../../kernel/call/call.ts';
import type { Meta } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../kernel/failure/failure.ts';
import { absent, declined } from '../../../composition.ts';
import type { Mac } from '../__setup__/mac.ts';
import { ask, asked, must, newMac } from '../__setup__/mac.ts';

// value: the truth of a grant while nothing delivers one, spelled here and never read from the product.
const truth = 'no build of Spwn hands the value to a machine yet';

// value: the words that would say a machine has the secret.
const promise =
    /receives|gets the|given the secret|has the use|give \S+ the use|the use of|already has|allowed to read/iu;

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
    test('every place a person reads of a grant says that no machine is handed the value', async () => {
        // Given - a secret, and a machine of this Mac
        const mac = await granting();

        // When - the help, the plan, the sheet, the answer, the second try and the lists are read
        const { inputs, summary } = metaOf(mac, 'vault.grant');
        const plan = await ask(mac.vault.calls, planned, 'vault.grant', grant);
        const answered = await must(mac, 'vault.grant', grant);
        const again = await asked(mac, 'vault.grant', grant);
        const places = {
            again: held(again.error)?.mode.when ?? '',
            answer: JSON.stringify(answered),
            help: summary,
            list: metaOf(mac, 'vault.list').summary,
            plan: JSON.stringify(plan.out),
            sheet: mac.presence.asked.join('\n'),
            to: inputs.find((one) => one.name === 'to')?.help ?? '',
        };

        // Then - each says the truth, and none says the machine has it
        const silent = Object.entries(places).filter(([, words]) => !words.includes(truth));
        const promising = Object.entries(places).filter(([, words]) => promise.test(words));
        expect([silent, promising]).toStrictEqual([[], []]);
    });

    test('no other word of the vault says a machine has a secret, and a refusal says no approval was recorded', async () => {
        // Given - a secret, an owner who declines, then cannot be asked, and what the window asks before a revocation
        const mac = await granting();
        const manifest = readFileSync(new URL('../../../brick.yaml', import.meta.url), 'utf8');
        const question = manifest.slice(manifest.lastIndexOf('vault.revoke:'));

        // When - each refusal and every help is read
        const refusals: string[] = [];
        for (const answer of [declined, absent]) {
            mac.presence.answer = answer;
            const { error } = await asked(mac, 'vault.grant', grant);
            refusals.push(held(error)?.mode.when ?? '');
        }
        const waiting = await ask(mac.vault.calls, background(), 'vault.revoke', {
            from: 'dev',
            secret: 'token',
        });
        const all = mac.vault.calls.map((one) => wordsOf(one.meta()));

        // Then - both say nothing was recorded, and no page promises
        expect(refusals.map((one) => one.includes('no approval was recorded'))).toStrictEqual([
            true,
            true,
        ]);
        const read = [...refusals, ...all, question, String(waiting.error?.message)];
        expect(read.filter((one) => promise.test(one))).toStrictEqual([]);
        expect(read.slice(-2).map((one) => one.includes('approv'))).toStrictEqual([true, true]);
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
