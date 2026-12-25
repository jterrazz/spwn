// value: how to interpret machine failures when earlier steps can have taken effect.
export const machineGuidance = {
    'hypervisor.crowded':
        'On recognized Wi-Fi, another guest appears to hold a bridged connection. Spwn refuses a second one.',
    'hypervisor.cut':
        'A command timed out while the guest agent still answered. Check for surviving work.',
    'hypervisor.interrupted':
        'An engine died during a private boot of this guest. Stop the machine once, even if it looks stopped, then start it.',
    'hypervisor.self-assigned':
        'Only a link-local address is available. The guest has no network lease.',
    'hypervisor.silent': 'The guest agent did not answer in time. Check for surviving work.',
    'hypervisor.stalled':
        'Tart hung and Spwn ended it. The message says what was left undone. Read the state before a retry.',
    'hypervisor.tart-held':
        'The file of Tart is gone, but `ps` lists a run of it. Shut the machine down from inside it. Nothing was placed.',
    'hypervisor.tart-unplaced':
        'Download, the check of the archive against its pinned SHA-256, extraction or placement of Tart failed. Nothing was placed.',
    'hypervisor.tart-untrusted':
        'The Tart file failed a path, ownership, identity or recorded checksum check. Refuse this copy. The checksum does not authenticate its original download.',
    'hypervisor.unaddressed':
        'Spwn obtained no address for lockdown. Check that the guest stopped, then start it again.',
    'hypervisor.unbridged':
        'The default network interface is absent or unreadable. Check the guest before another bridged start.',
    'hypervisor.unlocked':
        'Lockdown could not be verified before bridging. Check that the guest stopped. A failed stop can surface as `hypervisor.unstopped`.',
    'hypervisor.unpinned': 'The registry image needs a digest. A tag can move.',
    'image.name-held':
        'A machine or a guest Spwn did not make has the name. Nothing was removed. Rename the recipe file or delete that machine.',
    'image.no-recipe':
        'The recipe is unreadable, lacks `vm.image.from`, declares unsupported `vm` fields or names an invalid image.',
    'image.no-room':
        'The new copy needs its room beside the old image. Free that much, or delete the image first and accept having none if the fetch or the build then fails.',
    'image.occupied':
        'What has the name is not a whole image Spwn made: a guest made by hand, or what an interrupted first fetch or build left. Deleting the image removes it. Machines keep their own disks.',
    'image.running':
        'A running image guest can block deletion or replacement. Recheck the guest and its saved identity.',
    'image.unpinned': 'The base must use `<repository>@sha256:<digest>` before fetching.',
    'machine.bad-mount':
        'Check for protected or missing folders, links and repeated leaf names. If a folder changed during startup, verify that the stop attempt succeeded.',
    'machine.bad-name':
        'Use 1 to 64 characters after normalization. Control and formatting marks are refused. Machine ids have separate, stricter rules.',
    'machine.bad-path':
        'Check the machine and both paths. Local copies exclude the home itself, paths outside it, links, hidden top-level folders and `Library`. Missing sources, devices, nested links and oversized trees can also fail.',
    'machine.bad-wake':
        '`--no-packet` requires `--tell`. The shipped adapter cannot notify you even if it accepts this combination.',
    'machine.crowded':
        'Spwn detected another guest using a bridge on Wi-Fi. Check the recorded and running guests.',
    'machine.interrupted':
        'An engine died in the middle of an earlier start. `spwn machines stop <machine> --yes` checks that the machine is stopped and frees it.',
    'machine.no-key':
        'The image leaves this Mac’s device key as the only login, and this build holds none. Open the signed app and check `spwn devices key`.',
    'machine.rebuild-unavailable':
        'Rebuild is closed until the hypervisor can bind operations to the identity of the guest.',
    'machine.rollback-failed':
        'The new guest program failed its version check and restoration failed too. Look for the previous copy at the reported path.',
    'machine.rolled-back':
        'The new guest program failed its version check. Recovery reported success. It can remove the failed copy if no previous copy exists. Check the guest.',
    'machine.running':
        'Stop the guest before resizing or deleting it. Deletion loses its disk and contents.',
    'machine.small-disk':
        'A disk can only grow. Check the machine and image sizes and the 256G minimum for macOS.',
    'machine.two-macs':
        'Spwn counts at least two other running macOS machines on this host and refuses another start.',
    'machine.unaddressed':
        'The paired Mac has no usable network or hardware address. The shipped adapter supplies neither.',
    'machine.unfollowed':
        'Creation succeeded but following the requested Machinefile failed. Check the machine and its followed path.',
    'machine.unlocked':
        'Lockdown failed or the key differed from the first pin. Check the guest and its network before retrying.',
    'machine.unready':
        'The guest leased no address or did not answer before its boot was spent. Start it again: nothing says that its lockdown failed.',
    'machine.unpinned':
        'A required host key is absent, late or different from the pin. Spwn refuses the unverified connection. Check that a guest started for this request stopped.',
    'machine.unreached':
        'Installing access for `admin`, connecting with the pinned key or updating the guest program failed. A failed start can leave a running machine.',
    'machine.unverified':
        'The guest program could not be verified against this build. Discarding the staged file can fail.',
    'machinefile.applying':
        'A plan or scheduled run holds this machine. Wait for it to finish before retrying.',
    'machinefile.bad-extends':
        'Check for cycles, depth over 8 files, more than 32 files or conflicting values for one key in independent parents.',
    'machinefile.bad-nightly':
        'Use `HH:MM`. Never combine `--nightly` and `--no-nightly` or pass either when the file chain declares `update-at`.',
    'machinefile.invalid':
        'Validation found an unknown key or refused value. A successful validation can still miss a planning failure.',
    'machinefile.night-cut':
        'A scheduled run was interrupted. Spwn tries that night once more. `machinefile list` says when the second attempt also stopped.',
    'machinefile.night-ended':
        'A person followed a file, changed the hour or unfollowed while the night worked. Nothing is left to do.',
    'machinefile.night-refused':
        'Unattended work refuses plans with admin steps. A completed refusal ends that night.',
    'machinefile.night-unpinned':
        'Updates of installed items still run. A source joined the file, or its name leads elsewhere. Following the same file again allows it and keeps the hour.',
    'machinefile.night-waits':
        'Updates of installed items can still run. New work of a project file always waits for an apply by day.',
    'machinefile.plan-changed':
        'The approved plan no longer matches the file or machine. Read the new plan.',
    'machinefile.root-kept': 'The plan ran but releasing administrator rights failed.',
    'machinefile.root-refused':
        'Spwn could not authorize the admin steps. A refusal at initial authorization prevents this plan from starting. Check for changes from an earlier update.',
    'machinefile.root-unsupervised':
        'An admin guard died or a guest admin command timed out. Later steps stop. Work may still be running as root and releasing rights can fail.',
    'machinefile.step-failed':
        'A step or the applied record failed. A step failure skips the rest of that key and its dependents. Independent keys can run. Check for partial work.',
    'machinefile.unknown-key':
        'Check the spelling and installed build. `extensions list` omits core keys such as `plugins` and `settings`.',
    'machinefile.unreadable':
        'Check whether the path is allowed and the file is readable, free of links and at most 1 MiB. Image builds restrict project reads to `machines/`.',
    'machinefile.unseen':
        'The apply request, or an update with steps, lacks the plan digest. Read the steps before authorizing them.',
    'plugins.already-there':
        'The command stands there and Spwn cannot call it its own. Do what the refusal says of the file it names.',
    'plugins.draft-unwritten':
        'Spwn could not write the draft to the named folder. Check for partial output.',
    'plugins.dump-unread':
        'A manager did not report its holdings. A partial draft could omit installed apps, so Spwn refuses to generate one.',
    'plugins.escalates':
        'A proposed user step can elevate privileges. Check the program and the other steps in the plan.',
    'plugins.no-program':
        'An admin step could not resolve the manager to an absolute path on the administrator search path.',
    'plugins.no-such-package':
        'Check for an ambiguous package name, missing package or unavailable version. A manager may have been installed before a deferred lookup failed.',
    'plugins.plan-changed':
        'The approved plan no longer matches the Library, machine records or installed lists. Read the new plan.',
    'plugins.record-unwritten':
        'Spwn could not save an installation record. Check whether the manager already made changes.',
    'plugins.removal-widens':
        'The manager would remove more than the plugin recorded as added. Review the simulated removal and any earlier steps.',
    'plugins.root-refused':
        'The admin request failed or was refused. Check the plan, any earlier changes and the installation record.',
    'plugins.root-unsupervised':
        'An admin guard died or a guest admin command timed out. Later steps stop. Work may still run as root. Release can fail and the record may be out of date.',
    'plugins.script-too-large':
        'The fetched script exceeds the 131,072-byte (128 KiB) limit for a single argument.',
    'plugins.signed-out':
        'The App Store is signed out. A `mas` install needs an app the account already owns.',
    'plugins.source-changed':
        'Check the manifest, referenced files, install method and any step needing daytime consent. A script URL does not pin the response bytes.',
    'plugins.step-failed':
        'A plugin step failed. Later steps can be skipped. Check the actual installation and the record. They may differ.',
    'plugins.still-needed':
        'Another installed plugin needs what this removal takes back. Remove both in one command, or the other first.',
    'plugins.still-required':
        'An installed formula or cask needs the selected formula. Review dependencies before retrying removal.',
    'plugins.unknown-writes':
        'A step cannot name its writes and lacks the required consent. Review the script and any earlier changes.',
    'settings.admin-step': 'Admin steps require an authorized Machinefile plan that names them.',
    'settings.damaged-block': 'The block markers do not pair. Spwn refuses the block change.',
    'settings.deleted-block': 'The owner removed the recorded block. Spwn refuses to recreate it.',
    'settings.not-applied': 'A setting step failed. Earlier effects or a shared choice can remain.',
    'settings.not-here-yet':
        'This Mac refuses a setting effect unless it explicitly allows this target. Administrator steps also require an authorized Machinefile plan.',
    'settings.owners-block':
        'The block was edited or has no matching record. Spwn refuses to overwrite it.',
    'settings.store-failed':
        'Spwn could not read or write the settings record. Check for changes on the machine.',
};
