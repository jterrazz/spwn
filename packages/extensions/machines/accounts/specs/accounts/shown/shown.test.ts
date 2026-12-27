import { newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import { settled } from '@spwn/core/engine/extensiontest/systems';
import { accounts } from '@spwn/extensions/accounts';

// value: the machine dev signed in to GitHub as one account.
function dev(account: string): Machine {
    return newMachine('dev', accounts())
        .answer(`${account}\n`, 0, 'gh', 'api', 'user', '--jq', '.login')
        .answer('', 0, 'gh', 'auth', 'logout');
}

// value: the sign-out of GitHub as a face asks it on the wire, with what it was given back.
async function left(here: Machine, word: Readonly<Record<string, unknown>>): Promise<string> {
    return await here.served({
        call: 'accounts.sign-out',
        input: { machine: 'dev', service: 'gh' },
        ...word,
    });
}

// value: the code a line answered, none when it did what it was asked, and the mark it carried.
function said(line: string): readonly [code: string, seen: string] {
    const code = /"code":"(?<code>[^"]*)"/u.exec(line)?.groups?.code ?? '';
    const seen = /"seen":"(?<seen>[^"]*)"/u.exec(line)?.groups?.seen ?? '';
    return [code, seen];
}

const isOut = (here: Machine): boolean => here.ran.some((one) => one.includes('logout'));

describe('shown', () => {
    afterEach(settled);

    test('another account signed in since the plan of a sign-out is refused, and stays signed in', async () => {
        // Given - the plan of the sign-out of ada, then bob signed in at her place
        const [, seen] = said(await left(dev('ada'), { planned: true }));
        const now = dev('bob');

        // When - the yes comes for ada
        const line = await left(now, { confirmed: true, seen });

        // Then - nobody is signed out, and it says who is there now
        expect(seen).toMatch(/^[0-9a-f]{16}$/u);
        expect([said(line)[0], isOut(now)]).toStrictEqual(['confirmation.changed', false]);
        expect(line).toContain('signed in as bob now');
    });

    test('another account signed in since a sign-out was asked with no plan stays signed in', async () => {
        // Given - a person at a terminal asked about the sign-out of ada, then bob signed in at her place
        const question = await left(dev('ada'), { seen: 'asking' });
        const now = dev('bob');

        // When - the yes comes for ada
        const line = await left(now, { confirmed: true, seen: said(question)[1] });

        // Then - the question said whose sign-in goes, and nobody is signed out
        expect(question).toContain('Sign dev out of GitHub as ada');
        expect([said(line)[0], isOut(now)]).toStrictEqual(['confirmation.changed', false]);
    });

    test('the account planned is the one the service is asked to sign out', async () => {
        // Given - the plan of the sign-out of ada, who is still there
        const here = dev('ada');
        const [, seen] = said(await left(here, { planned: true }));

        // When - the yes comes for her
        const [code] = said(await left(here, { confirmed: true, seen }));

        // Then - it is not asked again, and the service's own sign-out ran
        expect([code, isOut(here)]).toStrictEqual(['', true]);
    });
});
