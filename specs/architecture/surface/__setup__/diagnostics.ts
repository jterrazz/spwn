import type { Meta } from '@spwn/core/kernel/call/call';
import {
    exit,
    failed,
    needsConfirmation,
    notFound,
    refused,
} from '@spwn/core/kernel/failure/failure';
import { table } from '@spwn/core/kernel/generator/generator';

import { modesOf } from '../../__setup__/rules/failures.ts';
import { productFiles } from '../../__setup__/syntax.ts';
import type { Tree } from '../../__setup__/tree.ts';
import { machineGuidance } from './machines.ts';

// value: reader guidance where the short diagnostic alone can obscure a limit, partial work or a recovery step.
const guidance = new Map(
    Object.entries({
        ...machineGuidance,
        'automations.no-job-manager':
            'Only macOS jobs are supported. The target needs `launchctl`.',
        'automations.not-removed':
            'Unloading or deleting the job failed. Check both the running job and the file.',
        'automations.not-yours':
            'The job is outside the current user’s jobs. Spwn does not use sudo to remove a system job.',
        'automations.outside':
            'Removal needs a plain file directly under the user’s `~/Library/LaunchAgents` with no links. Shared or missing files fail. On This Mac the file operations are unavailable, so removal can fail before `bootout`.',
        'automations.spwns-own':
            'The job label begins with the protected `sh.spwn.` prefix. The check is case-sensitive.',
        'awake.battery-low':
            'The Mac reports 20% or less while on battery. Even `--battery` cannot override this check for a Spwn hold.',
        'awake.follows-its-mac':
            'A guest sleeps and wakes with its Mac. It cannot take a separate hold.',
        'awake.lid-not-held':
            'The lid request failed after authorization. Check the sleep setting and any remaining hold.',
        'awake.lid-refused':
            'The admin request for `pmset` was refused. An ordinary hold can remain. Replacing a lid hold releases the earlier one first.',
        'awake.not-a-mac': 'The target lacks the Mac power manager this operation needs.',
        'awake.not-kept':
            'Spwn has no active hold to end. Another program can still keep the Mac awake.',
        'command.call-broke': 'An error escaped the call while Spwn was answering it.',
        'confirmation.mismatch':
            'The word after `--confirm` does not match the target. Check the target and read the new plan.',
        'confirmation.name-needed':
            'Repeat the exact name with `--confirm` after reviewing the question.',
        'confirmation.needed':
            'The call needs consent. Check its help and the proposed change before confirming.',
        'confirmation.word-needed':
            'Type the requested word with `--confirm` after reviewing the question.',
        'device.no-key':
            'The device key is unavailable. Check Secure Enclave support and the wrapped key file, including its owner, mode and contents.',
        'device.rolled-back':
            'The pairing book or its stored head appears older than a version this engine has seen. Spwn refuses to trust it.',
        'device.unchecked': 'Keychain access failed. Spwn could not verify the pairing book.',
        'device.unknown':
            'No matching paired device was found. Pairing and an outbound SSH route are separate.',
        'engine.bad-lines':
            'Use a nonnegative safe integer for the log line count. Omission selects 50.',
        'engine.bad-since':
            'Use a positive integer with no leading zero followed by `m`, `h` or `d`.',
        'engine.cancelled':
            'Cancellation reached a running operation. Check for remaining changes.',
        'engine.closed': 'No engine answered on the socket. Check the app and selected channel.',
        'engine.declared':
            'The followed Machinefile controls this extension. Edit the file. The switch command never rewrites it.',
        'engine.interrupted':
            'The engine closed or restarted during the operation. Check for partial work.',
        'engine.job-failed': 'A job failed. The manual beat continues with other applicable jobs.',
        'engine.machine-kept':
            'A machine failed to stop. Quit or restart cannot finish. Other machines may already have stopped.',
        'engine.machines-unread':
            'Spwn could not list the machines to stop before quitting or restarting.',
        'engine.no-home':
            'No usable preferences path: the account has no home. `preferences edit` stops here before opening any editor.',
        'engine.no-terminal':
            'Choosing a machine needs a terminal: input or errors must be one, so a script has no choice to keep. Use `--on` where offered.',
        'engine.off':
            'The extension is disabled. Effects outside Spwn, including shared ports, can remain active.',
        'engine.two-copies':
            'The app is in both `/Applications` and `~/Applications`. The refusal names each path. Nothing was removed.',
        'engine.unremoved':
            'Uninstall could not validate the paths or finish the removal. Some items may already be gone.',
        'extension.claimed':
            'Spwn refused the operation because the folder belongs to another program or Spwn could not verify who owns it.',
        'extension.machine-unreachable': 'Spwn could not reach the selected machine.',
        'extension.no-home':
            'No usable home was available. Guests use their own commands to access a home.',
        'failure.silent':
            'The agent did not answer in time. Repeated silence can delay the next attempt. Starting or stopping the machine resets the wait.',
        'findings.by-hand': 'This item requires manual repair. No action call is available.',
        'journal.bad-since':
            'Use one to six digits with no leading zero followed by `m`, `h` or `d`.',
        'keychain.locked':
            'The keychain refused access as locked. Verify the items and the book before retrying.',
        'keychain.untrusted':
            'The keychain rejected access. Check the signature of this build and which build kept the item.',
        'library.bad-address':
            'Use HTTPS or SSH. Local paths, `file://`, `http://` and executable Git transports are refused.',
        'library.bad-kind': 'Use `image`, `plugin`, `pack`, `template` or `machinefile`.',
        'library.clone-moved':
            'You committed in the clone, or moved it to another commit. Spwn reads none of it until `sources update <name>` takes the commit it is at now.',
        'library.exists': 'A file of yours already has this name. Choose another destination.',
        'library.no-file':
            'The named source lacks the file. Lookup does not fall back to another source.',
        'library.signed-address':
            'The address contains credentials that would be stored and printed. Keep sign-in details out of the URL.',
        'library.unreachable':
            'Git could not reach the remote or sign in. Fetches do not prompt for a password. Check the saved source.',
        'memory.behind':
            'The stored data needs migration. Only the engine can migrate it. An offline reader refuses this version.',
        'memory.closed':
            'Memory has not been opened. Only the engine holding its folder can open it.',
        'memory.keychain-kept':
            'Reset could not clear the requested keychain items. Some may already be gone. Check the keychain and stored state.',
        'memory.other-shape':
            'The stored shape is newer or unrecognized. Spwn refuses to open it. Preserve the database and any copies.',
        'memory.unmigrated':
            'A migration step failed. The transaction should roll back. Check the original database and the copy beside it.',
        'permissions.already-granted':
            'The latest report says granted. The request to open the pane stops here. A report can be stale.',
        'ports.bad-url':
            'Declare an HTTP or HTTPS URL with a host and no user information. Keep secrets out of the entire URL. It is stored in full.',
        'ports.no-funnel-port':
            'The three supported Funnel ports (443, 8443 and 10000) are all in use.',
        'ports.not-shared':
            'Spwn lacks a matching share in its table. Check the actual serving network, especially after reset.',
        'ports.refused':
            'Tailscale refused a request. Check the live configuration before retrying.',
        'ports.signed-out':
            'Spwn could not confirm that Tailscale is signed in. Check `tailscale status` on the named machine.',
        'ports.still-shared':
            'The old share may still serve traffic. Only a saved pending withdrawal can retry on later beats while the job runs. Retry audience and HTTPS changes yourself.',
        'ports.taken':
            'Check for a serving entry on the requested port. A guest routed through a Mac may have reached 20 entries or exhausted ports 40000–40999.',
        'ports.unreadable':
            'Spwn could not read listeners, serving state or its records. Verify the live network configuration.',
        'record.damaged':
            'A stored document failed validation. A read or `amend` can fail. A separate `put` can overwrite the damaged row.',
        'servers.bad-check':
            'Use an HTTP or HTTPS URL with a host, or a host and port from 1 to 65535. Keep secrets out of the URL. Spwn stores it and passes it to the probe.',
        'servers.declared':
            'The followed Machinefile sets this server switch. The command cannot override or edit the file.',
        'storage.home-cache':
            'On This Mac, `storage free` needs `--folder .cache` and bare `--yes`. A Machinefile step can empty the cache without either flag.',
        'storage.linked':
            'Spwn could not rule out a link in the path. Check that the machine is reachable and the path is readable before retrying.',
        'storage.no-home': 'The operation needs an accessible home. Guests use their own commands.',
        'storage.not-erased': 'Erasure failed. Some data may already be gone.',
        'storage.not-freed': 'Cache cleanup failed. Some entries may already be gone.',
        'storage.not-moved': 'The move failed. Check both locations for data.',
        'storage.other-spelling':
            'The disk ignores letter case and holds the folder under another name. Check whose it is before renaming or deleting it.',
        'system.archive-too-large':
            'The archive exceeds its total, per-entry or entry-count limit.',
        'system.changed':
            'A file, path or directory changed during the operation. Check both locations after a move. Some files may already have moved.',
        'system.hostile-archive':
            'Extraction rejects links, absolute or climbing paths, repeated entries and entries other than plain files and folders.',
        'system.interrupted': 'The program was interrupted. Check for remaining child processes.',
        'system.link':
            'A symbolic link blocked this operation. Check both the target and its parent folders.',
        'system.no-door':
            'The engine has no file adapter for this operation on the target. For example, on This Mac the launch job extension cannot remove the file.',
        'system.not-admin':
            'The admin step lacks a matching `sudo: true` declaration in the plugin manifest.',
        'system.open-folder':
            'The parent directory is writable by everyone. This check alone does not exclude group write access.',
        'system.other-disk':
            'Erase and move refuse to cross into a nested filesystem. Check for partial changes.',
        'system.root-refused':
            'The plan lacked authorization or requested a command outside it. Check for earlier admin steps and any remaining rights.',
        'system.too-large':
            'The file exceeds the read limit. Even a read that began within the limit can exceed it as the file grows.',
        'system.too-long':
            'A root step timed out in a guest. Without a local guard there, its children may still run as root.',
        'system.too-much-output':
            'The process exceeded its output budget. Check for remaining child processes.',
        'system.two-names':
            'A second hard link could lead outside the folder. The operation refuses the file.',
        'vault.already-granted':
            'The vault already records your approval for this machine, which holds the value from its next start by Spwn.',
        'vault.book-unread':
            'One record holds every name and grant, so none can be told until it is set aside. The values stay in the keychain.',
        'vault.no-field':
            'No input field could be shown. It needs macOS and the account at the console of this Mac.',
        'vault.no-keychain':
            'The keychain refused or the operation was cut. Check the name in the listing before retrying.',
        'vault.no-sign-in': 'No build of Spwn reads a sign-in for the vault yet.',
        'vault.not-granted':
            'No grant matches this secret and this creation of the machine. After a rename use the original id shown by `vault list`.',
        'vault.unfit-machine':
            'A secret is kept in memory alone. The machine is no Linux guest, its swap is on, or its folder of secrets is not its own.',
        'vault.unknown-machine':
            'Spwn could not find a matching local machine. After a rename use its stable id for revocation.',
        'vault.unproved-machine':
            'The guest there may not be the one Spwn made, so it is handed no secret.',
        'vault.unreached-machine':
            'The guest runs and did not answer the vault within ten seconds, or ended its command otherwise.',
    }),
);

// value: the types of a failure by the name its declaration gives them, whose exit the kernel alone computes (`exit`).
const types = new Map(Object.entries({ failed, needsConfirmation, notFound, refused }));

function exitOf(type: string): string {
    const found = types.get(type);
    return found === undefined ? '' : String(exit(found));
}

export function diagnostics(tree: Tree, shown: readonly Meta[]): string {
    const errors = shown.flatMap((meta) => meta.errors);
    const declared = productFiles(tree).flatMap((file) => modesOf(tree, file));
    const exits = new Map([
        ...declared.map((mode) => [mode.code, exitOf(mode.type)] as const),
        ...errors.map((mode) => [mode.code, String(exit(mode.type))] as const),
    ]);
    const files = new Map(declared.map((mode) => [mode.code, mode.file] as const));
    const conditions = new Map([
        ...declared.map((mode) => [mode.code, mode.when] as const),
        ...errors.map((mode) => [mode.code, mode.declared.when] as const),
    ]);
    const rows = [...conditions.keys()].toSorted().map((code) => {
        const name = `\`${code}\``;
        const file = files.get(code);
        return [
            file === undefined ? name : `[${name}](../../${file})`,
            exits.get(code) ?? '',
            guidance.get(code) ?? conditions.get(code) ?? '',
        ];
    });
    return [
        '\n## What does this failure mean?',
        'Linked codes lead to their declarations. Each condition describes one operation. Even if that operation made no change, an earlier step or another key may have changed the machine. This index includes internal diagnostics and the example extension. A declaration alone does not make a feature available. For example, the [protocol between engines](../../packages/core/engine/link/README.md) defines failures even though the app has no device-key transport.',
        'An exit number is the [status](../../packages/core/kernel/failure/failure.ts) the type of the failure gives a command that ends on it. A failure can also be caught, translated or reported inside another, whose exit the command then takes, or inside a result. Read the actual exit status. Check the target after a failure, especially after interruption, a change to system settings or a step with administrator rights. A diagnostic cannot prove that cleanup succeeded.',
        table(['Failure', 'Exit', 'Condition or next check'], rows),
    ].join('\n\n');
}
