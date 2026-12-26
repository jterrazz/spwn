import { failed, notFound, refused } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const missing = new Mode({
    code: 'hypervisor.missing',
    repair: 'name a guest of this Mac, as `spwn machines list` names it',
    type: notFound,
    when: 'the hypervisor has no guest of that name',
});

export const unlocked = new Mode({
    code: 'hypervisor.unlocked',
    repair: 'start it again; its disk is as it was. When it fails again, the words after its name say why',
    type: failed,
    when: 'the guest was not read locked down behind the Mac, so it was stopped and never put on the network',
});

export const unaddressed = new Mode({
    code: 'hypervisor.unaddressed',
    repair: 'start it again; a slow boot alone can end this way, and its disk is as it was',
    type: failed,
    when: 'the guest behind the Mac leased no address, so its lockdown could not run and it was stopped',
});

export const unbridged = new Mode({
    code: 'hypervisor.unbridged',
    repair: 'connect the Mac to a network, then start the guest again',
    type: refused,
    when: 'the Mac has no default network interface to put the guest onto',
});

export const crowded = new Mode({
    code: 'hypervisor.crowded',
    repair: 'stop the guest bridged there first, or connect the Mac to its network by Ethernet',
    type: refused,
    when: 'the Mac reaches its network by Wi-Fi, whose bridge leases one guest at a time, and another guest already runs bridged onto it, so nothing was booted',
});

export const selfAssigned = new Mode({
    code: 'hypervisor.self-assigned',
    repair: 'stop every other guest bridged onto the same Wi-Fi, or connect the Mac by Ethernet, then start it again',
    type: failed,
    when: 'the guest booted onto the network gave itself only a link-local address: no server of the network leased it one',
});

export const unstopped = new Mode({
    code: 'hypervisor.unstopped',
    repair: 'stop it again; if it still runs, quit Spwn, which stops what it runs',
    type: failed,
    when: 'the hypervisor still runs the guest after it was asked to stop it',
});

export const unguarded = new Mode({
    code: 'hypervisor.unguarded',
    repair: 'start it behind the Mac, or from an image that declares its default login',
    type: refused,
    when: 'a guest was asked onto the network with no lockdown to run on it',
});

export const interrupted = new Mode({
    code: 'hypervisor.interrupted',
    repair: 'run `spwn machines stop <machine> --yes`, which checks that it is stopped, then start it again',
    type: refused,
    when: 'the engine ended in the middle of an earlier private boot of this guest, so nothing says yet that it is stopped',
});

export const running = new Mode({
    code: 'hypervisor.running',
    repair: 'stop it, then delete it',
    type: refused,
    when: 'the guest runs, so it is not deleted',
});

export const halted = new Mode({
    code: 'hypervisor.halted',
    repair: 'start it, then run the command again',
    resting: 'stopped',
    type: refused,
    when: 'the guest does not run, so no command runs in it',
});

export const tartMissing = new Mode({
    code: 'hypervisor.tart-missing',
    repair: 'install Spwn again, which places its own tart, then open it again',
    type: notFound,
    when: "the engine's own tart is not in its folder of data, so no machine of its own is run or read",
});

export const tartUntrusted = new Mode({
    code: 'hypervisor.tart-untrusted',
    repair: "move the `tart` folder out of Spwn's data folder, then ask again: on a Mac, Spwn places its own there; the folder of its machines stays where it is",
    type: refused,
    when: "the engine's own tart is not a program of this system that only the engine's account can change, or not the file the engine read, so it is never run",
});

// invariant: the program that runs a machine is never placed under one that still runs.
export const tartHeld = new Mode({
    code: 'hypervisor.tart-held',
    repair: 'shut that machine down from inside it, then ask again: Spwn places its tart once none runs',
    type: failed,
    when: "the engine's own tart is gone while a run of it still holds a machine, so none is placed until that machine stops",
});

export const taken = new Mode({
    code: 'hypervisor.taken',
    repair: 'name the new machine another way, or delete the one there first',
    type: refused,
    when: 'a guest of that name is there already, so none is made over it',
});

export const unplaced = new Mode({
    code: 'hypervisor.tart-unplaced',
    repair: 'check that this Mac reaches github.com, then open Spwn again; nothing was placed',
    type: failed,
    when: "the engine's own tart could not be placed in its folder of data: its release was not fetched, or its archive was not unpacked",
});

export const unpinned = new Mode({
    code: 'hypervisor.unpinned',
    repair: 'name the image as <repository>@sha256:<digest>',
    type: refused,
    when: 'an image of a registry was not named by its digest, so a tag that moves could change what is fetched; nothing was fetched',
});

export const unshared = new Mode({
    code: 'hypervisor.unshared',
    repair: 'share a folder whose path is absolute, clean, and has no colon nor comma',
    type: refused,
    when: 'a folder handed to a guest is not an absolute clean path, or holds a colon or a comma the hypervisor reads as its own, so nothing was booted',
});

export const unbooted = new Mode({
    code: 'hypervisor.unbooted',
    repair: 'read the cause, then start it again',
    type: failed,
    when: 'the hypervisor could not boot the guest',
});

// value: macOS refused to run one more guest of its own kind: the two it runs may belong to any app or account of this Mac.
export const full = new Mode({
    code: 'hypervisor.full',
    repair: 'stop a macOS guest that runs on this Mac, in Spwn or in the app or account that started it, then start this one again',
    type: refused,
    when: 'this Mac already runs two macOS guests, whoever started them, and macOS runs two at most, so this one was not started',
});

export const noInput = new Mode({
    code: 'hypervisor.no-input',
    repair: "update the guest's agent in the machine, or make the machine again from a current image, then run it again",
    type: failed,
    when: "the machine did not take the private input of a command, so the command did not run; the input was given in no other way, since a command's words are read by other programs and kept in the machine's log",
});

export const stalled = new Mode({
    code: 'hypervisor.stalled',
    repair: 'check the machine it names, then ask again; when it comes back, restart this Mac',
    type: failed,
    when: 'the program that runs the machines gave no sign of progress in its time, so it was ended, and what it was asked may be undone',
});

export const silent = new Mode({
    code: 'hypervisor.silent',
    repair: 'open a session on the machine (a Mac at its login window answers no command until someone logs in at its screen), check that `spwn machines exec` reaches it, then run it again',
    type: failed,
    when: "the guest's agent answered no command in its time, so the command was stopped and what it started killed",
});

export const cut = new Mode({
    code: 'hypervisor.cut',
    repair: 'run it again; a command that needs longer is an act, which is given its own time',
    type: failed,
    when: "the command ran past the time it was given while the guest's agent still answers, so it was stopped and what it started killed",
});
