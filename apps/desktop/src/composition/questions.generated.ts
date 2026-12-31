import type { Question } from '@spwn/core/extension/display';

/** The question each call that asks says before it runs, by the name of the call; written by `make generate` from the declarations. */
export const questions: Readonly<Record<string, Question>> = {
    'accounts.sign-out': {
        detail: 'The machine is signed out of the service, by the sign-out the service gives.',
        loses: 'The sign-in on the machine, until it is signed in again.',
        title: 'Sign out of this service?',
    },
    'automations.remove': {
        detail: 'The automation no longer runs on the machine.',
        loses: 'Its schedule and its history.',
        title: 'Remove this automation?',
    },
    'devices.forget': {
        detail: 'For a linked Mac, remove the outbound route. For a paired device, revoke its access to this Mac through Spwn.',
        loses: 'Only the route or the pairing is removed. SSH access is unchanged.',
        title: 'Forget this device?',
    },
    'devices.link': {
        detail: 'Spwn connects over SSH to the host of device-target in preferences.yaml.',
        loses: 'Nothing is lost. The way to the other Mac is kept here only if it answers.',
        title: 'Link this Mac?',
    },
    'engine.quit': {
        detail: 'The program stops, and its machines stop with it only when that is asked.',
        loses: 'What is running and was not saved.',
        title: 'Quit Spwn?',
    },
    'engine.uninstall': {
        detail: 'The app, its command on PATH and what it keeps for itself are removed from this Mac; the disks of your machines and your preferences stay.',
        loses: 'Its memory, its log, its caches, what its window keeps and its items in the keychain.',
        title: 'Uninstall Spwn?',
    },
    'images.delete': {
        detail: 'The image is removed from this Mac; the machines made from it keep their own disks.',
        loses: 'The image, until it is fetched again.',
        title: 'Delete this image?',
    },
    'machinefile.apply': {
        detail: 'The steps of the plan shown are run on the machine, and no others.',
        loses: 'What the steps replace on the machine.',
        title: 'Apply this Machinefile?',
    },
    'machinefile.unfollow': {
        detail: 'The machine is no longer brought to what the file says.',
        loses: 'The link between the machine and the file, with its scopes and its protection; nothing installed is removed, and a plan already running finishes.',
        title: 'Stop following this Machinefile?',
    },
    'machinefile.update': {
        detail: 'Each item the file lists moves as far as the file allows; the file itself is not written.',
        loses: 'The versions the items had before.',
        title: 'Update from this Machinefile?',
    },
    'machines.cleanup': {
        detail: 'Every stopped throwaway machine is deleted, or only those named.',
        loses: 'Their disks, and everything on them that is nowhere else.',
        title: 'Clean up these machines?',
    },
    'machines.delete': {
        detail: 'The machine is stopped and removed.',
        loses: 'Its disk, and everything on it that is nowhere else.',
        title: 'Delete this machine?',
    },
    'machines.rebuild': {
        detail: 'Make a new machine from the same Machinefile instead.',
        loses: 'Nothing changes.',
        title: 'Rebuild is not available yet',
    },
    'machines.restart': {
        detail: 'The machine is shut down, then started again.',
        loses: 'What runs on it and was not saved.',
        title: 'Restart this machine?',
    },
    'machines.stop': {
        detail: 'The machine is shut down.',
        loses: 'What runs on it and was not saved.',
        title: 'Stop this machine?',
    },
    'memory.reset': {
        detail: 'What the program fills again by itself is emptied.',
        loses: 'What it mirrors and what it saw, until it reads them again. What a machine follows, shares or holds stays.',
        title: 'Reset the memory?',
    },
    'plugins.install': {
        detail: 'It goes on the machine with what it requires; a script among them runs what it alone says.',
        loses: 'Nothing is removed. Type the plugin again to give the word.',
        title: 'Install this plugin?',
    },
    'plugins.remove': {
        detail: 'What its install added is removed from the machine.',
        loses: 'What its install added. What you changed by hand in its files stays. Type the plugin again to give the word.',
        title: 'Remove this plugin?',
    },
    'plugins.update': {
        detail: 'Its manager installs the newest version it holds, as the plan says before anything runs.',
        loses: 'Nothing is removed. Type the plugin again to give the word, or the machine to update every plugin it holds.',
        title: 'Update this plugin?',
    },
    'ports.share': {
        detail: 'Anyone on the internet reaches the port once it is shared, through its Mac when a guest has no Tailscale signed in; a private share asks nothing.',
        loses: 'Who could not reach the port, anyone on the internet, can reach it once shared.',
        title: 'Share this port with the internet?',
    },
    'rules.choose': {
        detail: 'The choice applies only to this guest.',
        loses: 'Its earlier choice for this rule.',
        title: 'Change the rule for this machine?',
    },
    'rules.disable': {
        detail: 'The rule stops running.',
        loses: 'Its protection until you enable it again.',
        title: 'Turn off this rule?',
    },
    'servers.disable': {
        detail: 'The machine keeps running and nothing is deleted; Spwn no longer starts it when it stops, whatever its Machinefile says.',
        loses: 'Your yes to keep it running, and its mark as a server unless its Machinefile marks it; its check is kept for the next enable.',
        title: 'Disable this server?',
    },
    'servers.enable': {
        detail: 'While Spwn is open, it starts this machine when Spwn opens and when it stops by itself, and asks its check every minute. To leave it stopped, press Stop in Spwn: a shutdown from inside the machine counts as stopping by itself.',
        loses: 'Nothing: `spwn servers disable` takes the mark back. The mark does not keep the machine: a stopped throwaway can still be deleted, until `spwn machines keep` keeps it.',
        title: 'Make this machine a server?',
    },
    'settings.unset': {
        detail: 'What Spwn wrote for the setting is taken back from the machine, as far as it is still as Spwn wrote it.',
        loses: 'The setting on the machine, until it is set again; a file you edited keeps your edit.',
        title: 'Take this setting back?',
    },
    'storage.erase': {
        detail: 'What the plugin keeps in the home of the machine is deleted.',
        loses: 'Its data, which nothing rebuilds.',
        title: 'Erase the data of this plugin?',
    },
    'storage.free': {
        detail: 'With no folder typed, everything in Library/Developer/Xcode/DerivedData, .npm/_cacache, .cache of the home is deleted. With .cache typed, that folder alone is, and on This Mac it is the only one. With images typed, the images fetched for machines that nothing uses any more are, but one Spwn cannot prove it fetched stays, and so does one whose disk a machine may share.',
        loses: 'Caches and downloads, which tools fetch or build again. Every program of the user shares .cache. Close what uses it first.',
        title: 'Free this space?',
    },
    'storage.move': {
        detail: 'The folder moves to where its tool keeps it now, each file checked before the old one goes.',
        loses: 'Nothing: a file that did not land stays where it was.',
        title: 'Move the folder this plugin left?',
    },
    'vault.remove': {
        detail: 'The secret is removed from the vault, and from the memory of each machine that holds it.',
        loses: 'Its value, which is kept nowhere else.',
        title: 'Remove this secret?',
    },
    'vault.revoke': {
        detail: 'The machine is no longer approved for this secret, and its copy is deleted. What a program already read stays with it.',
        loses: 'Your approval, until you give it again.',
        title: 'Take back this approval?',
    },
};
