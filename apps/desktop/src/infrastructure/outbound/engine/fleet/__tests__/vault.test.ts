import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

// value: what ends a removal, as the engine says it, then as the window does.
const next = (name: string): string =>
    `its removal is not finished: run \`spwn vault remove ${name} --yes\` again`;
const said = (name: string) => ({
    name,
    purpose: UNSERVED,
    unfinished: `Its removal is not finished: run spwn vault remove ${name} --yes again.`,
});

describe('vault', () => {
    test('vault.list crosses as names, kinds and what became of a copy alone: a machine sees what it is granted, and no field beyond is kept', () => {
        // Given - an engine whose answer carries, against its contract, a value beside each name
        const { engine, fleet } = told();
        const secrets = [
            {
                added: '2026-12-01T08:00:00Z',
                copies: [
                    {
                        copy: 'ready on the machine',
                        machine: 'domekitchen-linux',
                        value: 'hunter2-copy',
                    },
                    { copy: 'not read', machine: 'web' },
                ],
                granted: ['domekitchen-linux', 'web'],
                kind: 'token',
                name: 'deploy-token',
                secret: 'hunter2-secret',
                value: 'hunter2-value',
            },
            {
                added: '2026-12-02T08:00:00Z',
                granted: [],
                kind: 'key',
                name: 'tailscale-key',
                value: 'hunter2-other',
            },
        ];

        // When - the machine's passwords are read, then this device's
        const machine = heard(fleet.passwords('m1'));
        engine.of('vault.list')[0]?.tell(line({ answer: { secrets } }));
        const device = heard(fleet.passwords('this-mac'));
        engine.of('vault.list')[1]?.tell(line({ answer: { secrets } }));

        // Then - asked with nothing; the machine's one, the device's two; no value anywhere in what was read
        expect(engine.of('vault.list').map(({ input, word }) => [input, word])).toStrictEqual([
            [{}, {}],
            [{}, {}],
        ]);
        const token = { kind: 'token', name: 'deploy-token', purpose: UNSERVED };
        const key = { kind: 'key', name: 'tailscale-key', purpose: UNSERVED };
        expect(valueOf(last(machine))).toStrictEqual([{ ...token, held: 'ready on the machine' }]);
        const both = 'domekitchen-linux: ready on the machine, web: not read';
        expect(valueOf(last(device))).toStrictEqual([{ ...token, held: both }, key]);
        expect(JSON.stringify([machine, device])).not.toContain('hunter2');
    });

    test('a removal not finished crosses with what ends it: beside its secret where it is granted, alone on this device', () => {
        // Given - an engine that let one secret go and still holds the other, each removal cut short
        const { engine, fleet } = told();
        const kept = { added: '2026-12-01T08:00:00Z', granted: ['domekitchen-linux'] };
        const unfinished = ['deploy-token', 'old-key'].map((name) => ({
            name,
            next: next(name),
            value: 'never shown',
        }));
        const answer = { secrets: [{ ...kept, kind: 'token', name: 'deploy-token' }], unfinished };

        // When - the machine's names are read, then this device's
        const [granted, here] = ['m1', 'this-mac'] as const;
        const [machine, device] = [heard(fleet.passwords(granted)), heard(fleet.passwords(here))];
        for (const asked of engine.of('vault.list')) {
            asked.tell(line({ answer }));
        }

        // Then - in the engine's words, as a sentence; no value anywhere in what was read
        const token = { kind: 'token', ...said('deploy-token') };
        expect(valueOf(last(machine))).toStrictEqual([token]);
        expect(valueOf(last(device))).toStrictEqual([token, said('old-key')]);
        expect(JSON.stringify([machine, device])).not.toContain('never shown');
    });

    test('an approval that hands nothing says why beside its secret on this device, and the machine is shown none', () => {
        // Given - a secret an earlier Spwn approved for the machine
        const { engine, fleet } = told();
        const row = { added: '2026-12-01T08:00:00Z', granted: [], kind: 'token', name: 'key' };
        const why = 'approved for web by an earlier Spwn: run `spwn vault grant key --to web`';

        // When - the machine's passwords are read, then this device's
        const [there, here] = ['m1', 'this-mac'] as const;
        const [machine, device] = [heard(fleet.passwords(there)), heard(fleet.passwords(here))];
        for (const asked of engine.of('vault.list')) {
            asked.tell(line({ answer: { secrets: [{ ...row, next: why }] } }));
        }

        // Then - the reason is a sentence of the window, on this device alone
        expect(valueOf(last(machine))).toStrictEqual([]);
        expect(valueOf(last(device))).toStrictEqual([
            {
                kind: 'token',
                name: 'key',
                purpose: UNSERVED,
                unfinished:
                    'Approved for web by an earlier Spwn: run spwn vault grant key --to web.',
            },
        ]);
    });

    test("the vault's row declares a name, a kind, who it is granted to, what became of each copy, where a program reads it, when it was kept and what is left to do, and no value", () => {
        // Given - the contract of vault.list, as the engine of this tree declares it
        const vault = '../../../../../../../../packages/core/engine/vault/contract/';
        const [listing, contract] = ['listing.ts', 'vault.ts'].map((file) =>
            readFileSync(new URL(`${vault}${file}`, import.meta.url), 'utf8'),
        );

        // When - the fields of its row are read
        const row = /wire\.document\('VaultRow', \{(?<fields>[^}]*)\}/u.exec(listing ?? '')?.groups
            ?.fields;
        const fields = Array.from(
            (row ?? '').matchAll(/(?<name>[\w-]+): wire\./gu),
            (found) => found.groups?.name ?? '',
        );

        // Then - seven fields, none a value; and the call is a read
        expect(fields.toSorted()).toStrictEqual([
            'added',
            'copies',
            'file',
            'granted',
            'kind',
            'name',
            'next',
        ]);
        expect(contract).toMatch(/mark: 'reads',\s+name: 'vault\.list'/u);
    });
});
