import { describe, expect, test } from 'vitest';

import type { Out } from '../../../application/ports/engine.port';
import { recordingsOf } from '../../../infrastructure/outbound/engine-replay/recordings';
import { keyOf } from '../../request-key';
import { aimed } from '../aim';
import { addressOf, driftAsked, findMachine, keyFound, machineKey, targetOf } from '../machines';

const recordingFor = await recordingsOf('two-macs');

function macs() {
    const asked = keyOf({ in: {}, watch: 'machines.list' });
    const exchange = recordingFor('two-macs').exchanges.find((one) => keyOf(one.request) === asked);
    const outs = (exchange?.answers ?? []).filter(
        (answer): answer is { out: Out<'machines.list'> } =>
            typeof answer === 'object' && answer !== null && 'out' in answer,
    );
    return outs.at(-1)?.out.All.Macs ?? [];
}

describe('machines', () => {
    test("a gesture goes to a VM's engine by its name, a far Mac's by its name, and this Mac's with no target", () => {
        // Given - the Macs of two-macs: this Mac with its VMs, and a far Mac
        const listed = macs();
        const here = listed.find((mac) => mac.ThisMac);
        const far = listed.find((mac) => !mac.ThisMac);
        const vm = here?.VMs?.[0];
        if (!here || !far || !vm) {
            throw new Error('two-macs records this Mac with a VM, and a far Mac.');
        }

        // When - the target of each is read
        const targets = [
            targetOf({ mac: here }),
            targetOf({ mac: far }),
            targetOf({ mac: here, vm }),
        ];

        // Then - none, the far Mac by its name, the VM by its name
        expect(targets).toStrictEqual([undefined, { name: far.Name }, { name: vm.Name }]);
    });

    test('a VM name two Macs bear is two rows, and each row acts on its own Mac', () => {
        // Given - two-macs, where this Mac now holds a VM named as the far Mac's
        const listed = macs();
        const far = listed.find((mac) => !mac.ThisMac);
        const twin = far?.VMs?.[0];
        if (!far || !twin) {
            throw new Error('two-macs records a far Mac with a VM.');
        }
        const both = listed.map((mac) =>
            mac.ThisMac ? { ...mac, VMs: [...(mac.VMs ?? []), { ...twin, IP: 'own' }] } : mac,
        );
        const here = both.find((mac) => mac.ThisMac);
        if (!here) {
            throw new Error('two-macs records this Mac.');
        }

        // When - each row is keyed, found again by its key, and aimed
        const rows = [here, far].map((mac) => {
            const key = machineKey(mac, twin.Name);
            const found = findMachine(both, key);
            return { key, on: found?.mac.Name, target: found && targetOf(found) };
        });

        // Then - the bare name is this Mac's, the address the far Mac's, and the far row carries its computer
        expect(rows).toStrictEqual([
            { key: twin.Name, on: here.Name, target: { name: twin.Name } },
            {
                key: `${twin.Name}.${far.Name}`,
                on: far.Name,
                target: { name: twin.Name, on: far.Name },
            },
        ]);
        expect(findMachine(both, `${twin.Name}.${here.Name}`)?.mac.Name).toBe(here.Name);
        expect(findMachine(both, `nope.${far.Name}`)).toBeUndefined();
    });

    test("a sign-in, a drift, a terminal and a ports read name each row's own VM in their input, by its address", () => {
        // Given - one VM name on this Mac and on the far Mac
        const listed = macs();
        const far = listed.find((mac) => !mac.ThisMac);
        const twin = far?.VMs?.[0];
        const here = listed.find((mac) => mac.ThisMac);
        if (!far || !twin || !here) {
            throw new Error('two-macs records this Mac, and a far Mac with a VM.');
        }

        // When - each row's calls are built
        const asked = [here, far].map((mac) => {
            const found = { mac, vm: twin };
            return {
                drift: driftAsked(found),
                named: addressOf(found),
                signIn: aimed(found, { Program: 'gh' }),
            };
        });

        // Then - this Mac's by the bare name, the far Mac's by its address, neither with a target
        const address = `${twin.Name}.${far.Name}`;
        expect(asked).toStrictEqual([
            {
                drift: { Machine: twin.Name },
                named: twin.Name,
                signIn: { input: { Machine: twin.Name, Program: 'gh' }, target: undefined },
            },
            {
                drift: { Machine: address },
                named: address,
                signIn: { input: { Machine: address, Program: 'gh' }, target: undefined },
            },
        ]);
    });

    test("another Mac's VM is keyed by its address even while no other machine bears its name, and a bare name typed from outside finds the same key", () => {
        // Given - two-macs as recorded: the far Mac's VM is the only one of its name
        const listed = macs();
        const far = listed.find((mac) => !mac.ThisMac);
        const vm = far?.VMs?.[0];
        if (!far || !vm) {
            throw new Error('two-macs records a far Mac with a VM.');
        }

        // When - it is keyed, found by that key, and its bare name is read as a text from outside
        const key = machineKey(far, vm.Name);
        const found = findMachine(listed, key);

        // Then - the address, that VM sent with its computer, and the bare name lands on that one key
        expect([key, found && targetOf(found), keyFound(listed, vm.Name)]).toStrictEqual([
            `${vm.Name}.${far.Name}`,
            { name: vm.Name, on: far.Name },
            key,
        ]);
    });

    test("a bare name is this Mac's VM before it is a Mac, as the engine reads it", () => {
        // Given - this Mac holds a VM named as the far Mac
        const listed = macs();
        const far = listed.find((mac) => !mac.ThisMac);
        const twin = listed.find((mac) => mac.ThisMac)?.VMs?.[0];
        if (!far || !twin) {
            throw new Error('two-macs records this Mac with a VM, and a far Mac.');
        }
        const both = listed.map((mac) =>
            mac.ThisMac ? { ...mac, VMs: [{ ...twin, Name: far.Name }] } : mac,
        );

        // When - the name is found
        const found = findMachine(both, far.Name);

        // Then - this Mac's VM
        expect([found?.mac.ThisMac, found?.vm?.Name]).toStrictEqual([true, far.Name]);
    });
});
