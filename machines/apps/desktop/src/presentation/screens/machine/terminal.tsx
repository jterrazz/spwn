import type { MachinesMacView, MachinesSshOutput, MachinesVM } from '@jterrazz/station-api';

import { addressOf } from '../../../domain/machines/machines';
import { useRead } from '../../dependencies/dependencies';
import type { Reading } from '../../dependencies/dependencies';
import { Openable } from '../../kit/openable';
import { OpenButton } from '../../kit/opens';
import { shownOrWithheld } from '../../ui/secret';
import { readingWord, SSH_WORDS } from '../../words/words';

export function terminalHeld(vm: MachinesVM, ssh: Reading<MachinesSshOutput>): string {
    if (!vm.SSH) {
        return `SSH ${SSH_WORDS.silent} on ${vm.Name}`;
    }
    if (ssh.kind === 'reading') {
        return readingWord(`the command that reaches ${vm.Name}`);
    }
    if (ssh.kind === 'failed') {
        return shownOrWithheld(ssh.error.message);
    }
    return `The engine gives no command that reaches ${vm.Name}`;
}

// invariant: the command is the engine's own, read on this Mac's engine, the one whose Mac opens the terminal:
// invariant: `machines.ssh` answers how this Mac reaches the VM, wherever it runs, asked by the VM's address.
export function TerminalButton({ mac, vm }: { mac: MachinesMacView; vm: MachinesVM }) {
    const ssh = useRead('machines.ssh', { Name: addressOf({ mac, vm }) });
    const openable = vm.SSH && ssh.kind === 'read' ? Openable.ofSsh(ssh.out) : undefined;
    return <OpenButton held={terminalHeld(vm, ssh)} label="Open in Terminal" openable={openable} />;
}
