import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { UNSERVED } from '../../../../../application/fleet/read.ts';
import { heard, last, line, valueOf } from './bench.ts';
import { told } from './told.ts';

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

    test("the vault's row declares a name, a kind, who it is granted to, what became of each copy, where a program reads it and when it was kept, and no value", () => {
        // Given - the contract of vault.list, as the engine of this tree declares it
        const contract = readFileSync(
            new URL('../../../../../../../../core/engine/vault/contract/vault.ts', import.meta.url),
            'utf8',
        );

        // When - the fields of its row are read
        const row = /wire\.document\('VaultRow', \{(?<fields>[^}]*)\}/u.exec(contract)?.groups
            ?.fields;
        const fields = Array.from(
            (row ?? '').matchAll(/(?<name>[\w-]+): wire\./gu),
            (found) => found.groups?.name ?? '',
        );

        // Then - six fields, none a value; and the call is a read
        expect(fields.toSorted()).toStrictEqual([
            'added',
            'copies',
            'file',
            'granted',
            'kind',
            'name',
        ]);
        expect(contract).toMatch(/mark: 'reads',\s+name: 'vault\.list'/u);
    });
});
