import { program } from '../../../../kernel/configuration/place.ts';
import type { Manifest, Permission } from '../../../../plugin/manifest.ts';

// value: what a permission lets an app do, as a person says it.
const lets: Readonly<Record<Permission, string>> = {
    accessibility: 'control the other apps',
    'full-disk-access': 'read all your files',
    'remote-desktop': 'show the screen with no one at it',
    'screen-recording': 'see the screen',
};

// value: the page of System Settings every privacy list is under.
const privacy = 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension';

// value: the page of one list, by the anchor macOS gives it (read in the Privacy & Security pane of macOS 27.2.1).
const listed = (anchor: string): string =>
    `x-apple.systempreferences:com.apple.preference.security?${anchor}`;

// value: where a permission is allowed: the page to open, and the name its list has on that macOS, none when the
// version is not known.
export type Place = { readonly name?: string; readonly page: string };

function numberOf(version: string): number | undefined {
    const read = /^(?<major>\d+)(?:\.(?<minor>\d+))?/u.exec(version)?.groups;
    return read?.major === undefined
        ? undefined
        : Number(read.major) * 100 + Number(read.minor ?? '0');
}

// value: the name of the list of apps that control the others. macOS 27.0 renamed it, and 27.3 split it in two, one
// for most apps and one for assistive tools (Apple's release notes of macOS 27.3).
function controlling(at: number): string {
    if (at >= 2703) {
        return 'System & App Protection Override';
    }
    return at >= 2700 ? 'Device Control and Data Access' : 'Accessibility';
}

// invariant: a list is named only as the macOS of that Mac names it. The page of Full Disk Access opens by its own link
// until macOS 27.3, whose release notes end it: the page above it opens there.
export function placeOf(permission: Permission, version: string): Place {
    const at = numberOf(version);
    if (at === undefined) {
        return { page: privacy };
    }
    switch (permission) {
        case 'accessibility': {
            return { name: controlling(at), page: listed('Privacy_Accessibility') };
        }
        case 'full-disk-access': {
            return {
                name: 'Full Disk Access',
                page: at >= 2703 ? privacy : listed('Privacy_AllFiles'),
            };
        }
        case 'remote-desktop': {
            return { name: 'Remote Desktop', page: listed('Privacy_RemoteDesktop') };
        }
        default: {
            return {
                name: at >= 1500 ? 'Screen & System Audio Recording' : 'Screen Recording',
                page: listed('Privacy_ScreenCapture'),
            };
        }
    }
}

// value: the app a person turns on in the list. macOS allows a command through the app that runs it.
function turnedOn(plugin: string, manifest: Manifest): string {
    const [command = plugin] = manifest.provides ?? [];
    return manifest.app?.bundle ?? `the app that runs ${command} (your terminal, for instance)`;
}

// value: a plugin whose app needs what only a person allows.
export type Needing = {
    readonly plugin: string;
    readonly needs: readonly Permission[];
    readonly turns: string;
};

export function needingOf(plugin: string, manifest: Manifest): Needing | undefined {
    const needs = manifest.permissions ?? [];
    return needs.length === 0 ? undefined : { needs, plugin, turns: turnedOn(plugin, manifest) };
}

function joined(parts: readonly string[]): string {
    return parts.length < 2
        ? parts.join('')
        : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`;
}

// invariant: a plan names no list, no command and no version of macOS, so a machine previewed before it exists says the
// same words.
export function foresaid({ needs, plugin, turns }: Needing): string {
    const all = joined(needs.map((one) => lets[one]));
    return `${plugin}: it works only once you allow ${turns} to ${all}. macOS lets no program do that for you: once it is installed, \`${program} plugins allow ${plugin}\` says where`;
}

// value: a Mac as the words about it need it: its name, its version, and whether it is the one Spwn runs on.
export type Seat = { readonly here: boolean; readonly name: string; readonly version: string };

// value: what opens the place of one permission, typed by a person: Spwn's own command on this Mac, and on another
// machine, whose screen Spwn never opens anything on, the command of macOS, typed there.
export function opening(plugin: string, seat: Seat, permission: Permission): string {
    return seat.here
        ? `\`${program} plugins allow ${plugin} --on "${seat.name}" --permission ${permission}\` opens it`
        : `\`open "${placeOf(permission, seat.version).page}"\` opens it, in a terminal there`;
}

// invariant: what is left to do is said as something to do, never as something missing: macOS tells no other program
// whether an app is allowed.
export function leftToDo({ turns }: Needing, seat: Seat, permission: Permission): string {
    const { name } = placeOf(permission, seat.version);
    const list = name === undefined ? '' : `, ${name}`;
    const at = seat.here ? '' : `at the screen of ${seat.name}, `;
    return `${at}in System Settings, Privacy & Security${list}, turn on ${turns}, so it can ${lets[permission]}`;
}
