import type { Question } from '@spwn/core/extension/display';

/** The question each call that asks says before it runs, by the name of the call; written by `make skeleton-generate` from the declarations. */
export const questions: Readonly<Record<string, Question>> = {
    'accounts.sign-out': {
        detail: 'The machine is signed out of the service, by the sign-out the service gives.',
        loses: 'The sign-in on the machine, until it is signed in again.',
        title: 'Sign out of this service?',
    },
    'agents.delete': {
        detail: 'The agent stops and is removed from its machine.',
        loses: 'Its conversation, and the work it had not saved.',
        title: 'Delete this agent?',
    },
    'agents.stop': {
        detail: 'The agent stops where it is.',
        loses: 'The turn it is in the middle of.',
        title: 'Stop this agent?',
    },
    'automations.remove': {
        detail: 'The automation no longer runs on the machine.',
        loses: 'Its schedule and its history.',
        title: 'Remove this automation?',
    },
    'devices.forget': {
        detail: 'Its pairing with this Mac is removed; nothing is deleted on the device.',
        loses: 'Its access to this Mac, until it is paired again.',
        title: 'Forget this device?',
    },
    'engine.quit': {
        detail: 'The program stops, and its machines stop with it only when that is asked.',
        loses: 'What is running and was not saved.',
        title: 'Quit Spwn?',
    },
    'engine.uninstall': {
        detail: 'The app, its command on PATH and what it keeps for itself are removed from this Mac; the disks of your machines and your preferences stay.',
        loses: 'Its memory, its log, its caches and its items in the keychain.',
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
        loses: 'The link between the machine and the file; nothing installed is removed.',
        title: 'Stop following this Machinefile?',
    },
    'machinefile.update': {
        detail: 'Each item the file lists moves as far as the file allows; the file itself is not written.',
        loses: 'The versions the items had before.',
        title: 'Update from this Machinefile?',
    },
    'machines.cleanup': {
        detail: 'What the machines no longer use is removed.',
        loses: 'What is removed, which is kept nowhere else.',
        title: 'Clean up these machines?',
    },
    'machines.delete': {
        detail: 'The machine is stopped and removed.',
        loses: 'Its disk, and everything on it that is nowhere else.',
        title: 'Delete this machine?',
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
        loses: 'What it mirrors and what it saw, until it reads them again; nothing only you can redo.',
        title: 'Reset the memory?',
    },
    'plugins.install': {
        detail: 'It goes on the machine with what it requires; a script among them runs what it alone says.',
        loses: 'Nothing is removed. Type the plugin again to give the word.',
        title: 'Install this plugin?',
    },
    'plugins.remove': {
        detail: 'What its install added is removed from the machine.',
        loses: 'What its install added. What you changed by hand in its files stays.',
        title: 'Remove this plugin?',
    },
    'ports.share': {
        detail: 'Anyone on the internet reaches the port once it is shared; a private share asks nothing.',
        loses: 'Who could not reach the port, anyone on the internet, can reach it once shared.',
        title: 'Share this port with the internet?',
    },
    'projects.apply': {
        detail: 'The steps of the plan are run for the project.',
        loses: 'What the steps replace.',
        title: 'Apply this project?',
    },
    'sandboxes.delete': {
        detail: 'The sandbox is removed from the project; its agents and their memory stay.',
        loses: 'The place: which agents share it, and the folders it shares with them.',
        title: 'Delete this sandbox?',
    },
    'servers.disable': {
        detail: 'The machine keeps running and nothing is deleted; Spwn no longer starts it with its Mac nor watches its health.',
        loses: 'Being started again and watched; its check is kept for the next enable.',
        title: 'Disable this server?',
    },
    'servers.enable': {
        detail: 'Spwn starts it with its Mac, watches its health, and asks before anything stops it.',
        loses: 'Nothing: what the machine exposes widens, and `servers disable` takes it back.',
        title: 'Make this machine a server?',
    },
    'settings.unset': {
        detail: 'What Spwn wrote for the setting is taken back from the machine, as far as it is still as Spwn wrote it.',
        loses: 'The setting on the machine, until it is set again; a file you edited keeps your edit.',
        title: 'Take this setting back?',
    },
    'skills.delete': {
        detail: 'The skill is removed from the project.',
        loses: 'The skill, for every agent that used it.',
        title: 'Delete this skill?',
    },
    'sources.remove': {
        detail: 'This Mac no longer follows the source; nothing is deleted, and every file of yours that names it is said.',
        loses: 'The files the source alone gives.',
        title: 'Stop following this source?',
    },
    'storage.erase': {
        detail: 'What the plugin keeps in the home of This Mac is deleted.',
        loses: 'Its data, which nothing rebuilds.',
        title: 'Erase the data of this plugin?',
    },
    'storage.free': {
        detail: 'What the machine can rebuild is deleted from its disk.',
        loses: 'Caches and downloads, which are fetched or built again.',
        title: 'Free this space?',
    },
    'storage.move': {
        detail: 'The folder moves to where its tool keeps it now, each file checked before the old one goes.',
        loses: 'Nothing: a file that did not land stays where it was.',
        title: 'Move the folder this plugin left?',
    },
    'vault.remove': {
        detail: 'The secret is removed from the vault.',
        loses: 'Its value, which is kept nowhere else.',
        title: 'Remove this secret?',
    },
    'vault.revoke': {
        detail: 'What was allowed to read the secret no longer is.',
        loses: 'The access, until it is given again.',
        title: 'Revoke this access?',
    },
    'workflows.stop': {
        detail: 'The run of the workflow is stopped where it is.',
        loses: 'The step it is in the middle of, and the steps after it.',
        title: 'Stop this workflow?',
    },
};
