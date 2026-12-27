import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';
import { Restated } from '../../../kernel/failure/restated.ts';
import { CpuCount } from './count.ts';

export { notRunning, unmade } from './resting.ts';

export const badPath = new Mode({
    code: 'machine.bad-path',
    repair: 'copy a file or a folder of your home, like ~/Documents/report.pdf, to or from <machine>:<path>',
    type: refused,
    when: 'one path of the copy cannot be read or written, so nothing was copied',
});

export const exists = new Mode({
    code: 'machine.exists',
    repair: 'name another destination, or copy again with --overwrite to replace it',
    type: refused,
    when: 'a file or a folder is already at the destination, and a copy never writes over one unless it is asked',
});

export const badName = new Mode({
    code: 'machine.bad-name',
    repair: 'name a machine in 1 to 64 characters, like `Dev Linux`, or by its id, as `spwn machines list` writes it, like `dev-linux`',
    type: refused,
    when: "a machine's name is 1 to 64 characters, with no control character and no invisible mark, and its id is lowercase letters, digits and dashes",
});

export const thisMacName = new Mode({
    code: 'machine.this-mac',
    repair: 'name the machine another way',
    type: refused,
    when: 'This Mac is the computer itself, so no machine takes its name',
});

export const noMachine = new Mode({
    code: 'machine.no-machine',
    repair: 'run `spwn machines list` to read the names',
    type: notFound,
    when: 'this host has no machine of that name',
});

export const alreadyRunning = new Mode({
    code: 'machine.already-running',
    repair: 'nothing to do: it is up, and `spwn machines list` shows it',
    type: refused,
    when: 'the machine is running, and a running machine cannot be started',
});

export const twoMacs = new Mode({
    code: 'machine.two-macs',
    repair: 'save your work in a macOS guest that runs on this Mac, stop it in Spwn or in the app or account that started it, then start this one again',
    type: refused,
    when: 'two macOS guests already run on this Mac, whoever started them, and macOS runs two at most',
});

export const running = new Mode({
    code: 'machine.running',
    repair: 'stop it with `spwn machines stop <machine>`, then delete it',
    type: refused,
    when: 'the machine runs, and a running machine is not deleted: what it holds would be lost',
});

export const resizeRunning = new Restated(running, {
    repair: 'save your work, run `spwn machines stop <machine> --yes`, then retry the edit',
    when: 'the machine must be stopped before you can resize it',
});

export const taken = new Mode({
    code: 'machine.taken',
    repair: 'run `spwn machines list` and choose a different name',
    type: refused,
    when: 'another machine is already known by that name or that id, case aside',
});

export const noImage = new Mode({
    code: 'machine.no-image',
    repair: 'run `spwn images list` and choose an image available on this Mac',
    type: notFound,
    when: 'this Mac has no image of that name to make the machine from',
});

export const badSize = new Mode({
    code: 'machine.bad-size',
    repair: 'write it like `8G` or `256G`',
    type: refused,
    when: 'a size is not a whole number followed by M, G or T, or a disk is not a whole number of gigabytes',
});

export const badCount = new CpuCount(badSize);

export const lowSpace = new Mode({
    code: 'machine.low-space',
    type: refused,
    when: 'the new disk would leave less than 15% free on the host or its capacity is unreadable',
    repair: 'check the host disk and free space before creating this machine',
});

export const smallDisk = new Mode({
    code: 'machine.small-disk',
    repair: 'ask for a disk at least as large as the one named',
    type: refused,
    when: 'the disk asked is under the one the machine or its image has, or under 256G for a machine running macOS: a disk only grows',
});

export const unasked = new Mode({
    code: 'machine.unasked',
    repair: 'give at least one of `--name`, `--cpus`, `--memory` and `--disk`',
    type: refused,
    when: 'the edit gives the machine no name and no size, so it would change nothing',
});

export const kept = new Mode({
    code: 'machine.kept',
    repair: 'leave kept machines in place. For cleanup, name a stopped throwaway from `spwn machines list`',
    type: refused,
    when: 'the machine named is kept, not a throwaway, and a cleanup deletes throwaways alone',
});

export const badMount = new Mode({
    code: 'machine.bad-mount',
    repair: 'choose an existing folder under your home like `code/app` and avoid links, private folders and duplicate folder names',
    type: refused,
    when: 'Spwn cannot share this folder with the guest',
});

export const badNetwork = new Mode({
    code: 'machine.bad-network',
    repair: 'ask `--network nat`, or `--network bridged` for a machine running macOS',
    type: refused,
    when: 'the network asked is neither `nat` nor `bridged`, or is `bridged` for a machine whose image is not locked down before it reaches the network',
});

export const badLines = new Mode({
    code: 'machine.bad-lines',
    repair: 'ask like `--lines 50`, or `--lines 0` for every line',
    type: refused,
    when: 'the lines asked are not a whole number from 0 to 10000',
});

export const unlocked = new Mode({
    code: 'machine.unlocked',
    repair: 'start it again with `spwn machines start <machine>`: its disk is as it was. When it fails again, the words after its name say why. If it prints another host key, ask who changed it before you use it',
    type: failed,
    when: 'the machine was not read locked down behind the Mac: it printed another host key than the one its first lockdown pinned, or its lockdown did not end, or the public password of its image could not be taken away, so it was stopped and never put on the network',
});

export const unready = new Mode({
    code: 'machine.unready',
    repair: 'start it again with `spwn machines start <machine>`: its disk is as it was, and a slow boot alone can end this way. When it fails again, `spwn machines logs <machine>` says what it printed',
    type: failed,
    when: 'the machine did not finish starting in the time its start waits for it, so it was stopped',
});

export const interrupted = new Mode({
    code: 'machine.interrupted',
    repair: 'run `spwn machines stop <machine> --yes`, which checks that it is stopped, then `spwn machines start <machine>`',
    type: refused,
    when: 'Spwn ended in the middle of an earlier start of this machine, before it could see whether it was stopped, so it is not started over',
});

export const noKey = new Mode({
    code: 'machine.no-key',
    repair: "open the Spwn app, whose signed build holds this Mac's device key, then ask again; `spwn devices key` prints the key once it is there",
    type: refused,
    when: "this Mac has no device key, and the image's own login is locked, so nothing could ever open a session on the machine; nothing was made or started",
});

export const crowded = new Mode({
    code: 'machine.crowded',
    repair: 'stop the machine named above first, or connect the Mac to its network by Ethernet, then start it again',
    type: refused,
    when: 'the Mac reaches its network by Wi-Fi, whose bridge leases one guest at a time, and another machine already runs on that network, so nothing was started',
});

export const unpinned = new Mode({
    code: 'machine.unpinned',
    repair: 'if the saved host key differs, stop and investigate with the owner. If no key was saved, verify the guest with its owner, save your work, stop it if running and use `spwn machines start <machine>` so Spwn can read the key through Tart',
    type: refused,
    when: 'Spwn could not verify the identity of this machine, so it refused the connection',
});

export const unreached = new Mode({
    code: 'machine.unreached',
    repair: 'start the machine again with `spwn machines start <machine>`; when it fails again, the words after its name say why',
    type: failed,
    when: "the machine could not be reached by this Mac's key under the host key pinned for it, that key could not be put in for its user admin, or a step of its program's update did not answer; a start that meets it stops the machine",
});

export const notMade = new Mode({
    code: 'machine.not-made',
    repair: 'nothing to do here: a machine made by hand keeps the program it has',
    type: refused,
    when: "this Mac's engine did not make the machine, so its program is never written there",
});

export const unverified = new Mode({
    code: 'machine.unverified',
    repair: 'start the machine again: the program is written again at its next start',
    type: failed,
    when: "the program written in the machine does not have the sum of this build's, so it was taken away and replaced nothing",
});

export const rolledBack = new Mode({
    code: 'machine.rolled-back',
    repair: 'start the machine again; when it fails again, update Spwn on this Mac',
    type: failed,
    when: 'the new program did not answer its version in its place, so the program before is back in its place',
});

export const rollbackFailed = new Mode({
    code: 'machine.rollback-failed',
    repair: 'put the program before back in its place by hand, from the name the sentence gives, then start the machine again',
    type: failed,
    when: 'the new program did not answer its version, and the program before could not be put back: it lies under the name after the colon',
});

export const badCommand = new Mode({
    code: 'machine.bad-command',
    repair: 'write the command after --, like `spwn machines exec dev -- uname -a`',
    type: refused,
    when: 'the command is empty, or a word of it holds a NUL, which no shell carries',
});

export const elsewhere = new Mode({
    code: 'machine.elsewhere',
    repair: "reach it from that Mac: run the same command there, with the machine's own name",
    type: refused,
    when: "the machine is one of another Mac, whose machines trust that Mac's key alone, and no session crosses the link yet",
});

export const noMac = new Mode({
    code: 'machine.no-mac',
    repair: 'check the pairing name with `spwn devices list`. Wake or unlock the Mac locally because this build cannot reach paired Macs for either action',
    type: refused,
    when: 'no Mac is paired under that name, so Spwn knows nowhere to reach',
});

export const unaddressed = new Mode({
    code: 'machine.unaddressed',
    repair: 'use the Mac itself. Current pairings cannot send wake packets, detect a return or supply a preboot address',
    type: refused,
    when: 'the pairing cannot provide the requested wake, return notification or preboot login',
});

export const badWake = new Mode({
    code: 'machine.bad-wake',
    repair: 'wake the Mac locally or use another wake service you already have. This build cannot send a wake packet or notify you when the Mac answers',
    type: refused,
    when: '--no-packet sends nothing, so without --tell the command would do nothing at all',
});

export const badMachinefile = new Mode({
    code: 'machine.bad-machinefile',
    repair: 'read what it says with `spwn machinefile validate <file>`, change the file, then make the machine again',
    type: refused,
    when: 'the Machinefile a machine is made from cannot be read, or holds what a machine could not follow, so nothing is made',
});

export const unfollowed = new Mode({
    code: 'machine.unfollowed',
    repair: 'the machine is kept: make it follow the file with `spwn machinefile follow <file> --on <machine>` once it can, or delete it',
    type: failed,
    when: 'the machine was made from a Machinefile, then could not follow it, so it follows none',
});

export const hostFailed = new Mode({
    code: 'machine.host-failed',
    repair: 'run `spwn doctor` to check the program that runs your machines, then try again',
    type: failed,
    when: 'what runs the machines on this host did not answer as expected',
});

export const unavailable = new Mode({
    code: 'machine.rebuild-unavailable',
    repair: 'leave this machine as it is, and make a new one from the same Machinefile with `spwn machines create <name> --from <machinefile>`',
    type: refused,
    when: 'Rebuild is not available yet',
});

export const previewUnread = new Mode({
    code: 'machine.preview-unread',
    repair: 'read it again with `spwn machinefile preview <file>`, then create with the digest it answers',
    type: refused,
    when: 'this engine showed no such preview of that file as it stands now, or has shown 32 others since, the most it keeps, so nothing was made',
});

export const previewUncoverable = new Mode({
    code: 'machine.preview-uncoverable',
    repair: 'create it without `--preview`, then read its own plan with `spwn machinefile plan --on <machine>` before you apply it',
    type: refused,
    when: 'that preview left a step unread, which only the machine can say (`coverable` is false), so no plan is ever covered by it and nothing was made',
});

export const pressNeeded = new Mode({
    code: 'machine.press-needed',
    repair: 'give `--press` a word no other create was given: one word ties one machine to its preview',
    type: refused,
    when: 'a create with --preview was given no word of its own, or one already used, so nothing was made',
});
