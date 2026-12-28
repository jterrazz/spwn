import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { marker } from '../../../../../kernel/secret/value.ts';
import { Technology } from '../../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { Host } from '../../../__tests__/machine/host.adapter.ts';
import { code, keep, owned } from '../../../__tests__/machine/owned.ts';
import { over } from '../../../composition.ts';
import { noMachine } from '../../../contract/modes.ts';

const context = background();

// value: one secret as a console writes it: its family, the words it is written in, and the part of them that must
// never cross.
type Written = { readonly family: string; readonly plain: string; readonly words: string };

const alnum = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// value: a draw of the proofs that gives the same secrets at each run, from its seed.
function drawing(seed: number): (below: number) => number {
    let state = seed;
    return (below) => {
        state = (Math.imul(state, 1_103_515_245) + 12_345) % 2_147_483_648;
        return Math.abs(state) % below;
    };
}

function drawn(next: (below: number) => number, from: string, count: number): string {
    return Array.from({ length: count }, () => from[next(from.length)] ?? 'A').join('');
}

// value: one secret of each family the screen withholds; every issuer prefix is built by join, so no file of the
// repository holds a string read as a token.
function onTheConsole(next: (below: number) => number): readonly Written[] {
    const password = `${drawn(next, alnum, 10)}Q9x`;
    const issued = [
        { family: 'GitHub', plain: `${['g', 'hp_'].join('')}${drawn(next, alnum, 36)}` },
        {
            family: 'GitHub fine-grained',
            plain: `${['github', '_pat_'].join('')}${drawn(next, alnum, 40)}`,
        },
        {
            family: 'Anthropic',
            plain: `${['sk-', 'ant-api03-'].join('')}${drawn(next, alnum, 40)}`,
        },
        {
            family: 'Slack',
            plain: `${['xo', 'xb-'].join('')}${drawn(next, '0123456789', 12)}-${drawn(next, alnum, 24)}`,
        },
        {
            family: 'AWS',
            plain: `${['AK', 'IA'].join('')}${drawn(next, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', 16)}`,
        },
        {
            family: 'a JWT',
            plain: `eyJ${drawn(next, alnum, 20)}.${drawn(next, alnum, 30)}.${drawn(next, alnum, 20)}`,
        },
        { family: 'a mixed run', plain: `A${drawn(next, alnum, 29 + next(30))}z7` },
    ].map((one) => ({ ...one, words: `cloud-init: token ${one.plain} written` }));
    return [
        ...issued,
        {
            family: "a URL's password",
            plain: password,
            words: `git clone https://bot:${password}@git.example/o/r`,
        },
        {
            family: 'an Authorization header',
            plain: password,
            words: `curl: Authorization: Bearer ${password}`,
        },
        {
            family: 'a query named for a token',
            plain: password,
            words: `GET /hook?id=4&access_token=${password} 401`,
        },
    ];
}

describe('console', () => {
    test('testTheConsoleOfAMachineIsItsLastRunThenWhatRanIt', async () => {
        // Given - a machine Spwn made and a guest made by hand, each with what its last run wrote
        const technology = new Technology({ name: 'dev' }, { name: 'byhand' })
            .wrote('dev', 'kernel up\nlogin: ready\n', 'tart run: the guest powered off\n')
            .wrote('byhand', 'mine\n', '');
        const shelf = inProcess();
        keep(shelf, 'dev', 'linux');
        const host = owned(technology, shelf);

        // When - both consoles are read
        const lines = await host.console(context, 'dev', 0);
        const byhand = await code(host.console(context, 'byhand', 0));

        // Then - the machine's own lines then the hypervisor's; the guest made by hand is no machine; nothing was done
        expect([lines, byhand, technology.asked()]).toStrictEqual([
            ['kernel up', 'login: ready', 'tart run: the guest powered off'],
            noMachine.code,
            [],
        ]);
    });

    test('testNoSecretAConsoleHoldsCrossesItsRead', async () => {
        // Given - forty rounds of one secret of each family the screen knows, drawn anew each round
        const next = drawing(20_261_130);
        const secrets = Array.from({ length: 40 }, () => onTheConsole(next)).flat();

        // When - each is written on the console of a machine between two lines, and the console is read
        const read = [];
        for (const secret of secrets) {
            const host = new Host({ name: 'dev', state: 'stopped' });
            host.consoles = new Map([['dev', ['boot', secret.words, 'login: ready']]]);
            const program = new Program({ calls: over(host, []).calls, name: 'spwn' });
            const [exit, answered, refused] = await program.told(context, [
                'machines',
                'logs',
                'dev',
            ]);
            const told = answered + refused;
            read.push([
                secret.family,
                exit,
                told.includes(secret.plain),
                told.includes(marker),
                answered.includes('"boot"') && answered.includes('"login: ready"'),
            ]);
        }

        // Then - no byte of a secret crossed, and the lines around it crossed whole
        expect(read).toStrictEqual(secrets.map((secret) => [secret.family, 0, false, true, true]));
    });
});
