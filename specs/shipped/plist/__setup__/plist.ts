import { fileURLToPath } from 'node:url';

import { channels } from '../../../../core/kernel/program/channels.ts';
import type { Channel } from '../../../../core/kernel/program/channels.ts';

const tree = fileURLToPath(new URL('../../../..', import.meta.url));

// value: the template Tauri merges into the bundle's own, by its path.
export const template = `${tree}app/desktop/native/Info.plist`;

// value: what a channel's bundle holds, by their paths, as `build-next.sh` or `build-release.sh` leaves it: its
// Info.plist, its own program, the catalogue of its icon, the licenses of others, and the programs under its resources: its engine, the guard
// of its root steps, and the command line the window's terminal and command run (QA-FINAL's N1). Their names inside
// the bundle are no channel's.
export function bundleOf(channel: Channel): {
    readonly app: string;
    readonly bundled: string;
    readonly bundledCatalogue: string;
    readonly bundledNotices: string;
    readonly commandLine: string;
    readonly engine: string;
    readonly guard: string;
    readonly program: string;
} {
    const app = `${tree}.artifacts/desktop/target/release/bundle/macos/${channels[channel].app}.app`;
    return {
        app,
        bundled: `${app}/Contents/Info.plist`,
        bundledCatalogue: `${app}/Contents/Resources/Assets.car`,
        bundledNotices: `${app}/Contents/Resources/Credits.rtf`,
        commandLine: `${app}/Contents/Resources/bin/spwn`,
        engine: `${app}/Contents/Resources/bin/spwn-engine`,
        guard: `${app}/Contents/Resources/bin/spwn-supervise`,
        program: `${app}/Contents/MacOS/${channels[channel].leaf}`,
    };
}

// value: the Dock icon's source folder, the sum recorded beside it, and the prebuilt catalogue compiled from it, by
// their paths.
export const iconSource = `${tree}app/desktop/native/icons/source/AppIcon.icon`;
export const iconSum = `${tree}app/desktop/native/icons/source/AppIcon.icon.sha256`;
export const catalogue = `${tree}app/desktop/native/icons/Assets.car`;

// value: the licenses of others the app carries, as `make licenses` writes them, by their path.
export const notices = `${tree}app/desktop/native/Credits.rtf`;

// value: a sentence of the window every build draws, the Guide's, and one the fixture alone holds, the purpose of its
// value: Mac mini: the first proves the page is read in the program, the second that no fixture is there.
export const everySaid = 'Nothing here is forced: skip any step and Spwn still runs.';
export const fixtureSaid = 'Runs your machines at home, day and night';

// value: the sentence macOS shows in the Local Network prompt of either channel's app (plan amendment 131).
export const sentence = 'Spwn connects to the machines it runs on this Mac.';

// value: the string a property list in XML holds under a key, none when it holds no such key.
export function stringOf(plist: string, key: string): string | undefined {
    const escaped = key.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
    return new RegExp(`<key>${escaped}</key>\\s*<string>(?<value>[^<]*)</string>`, 'u').exec(plist)
        ?.groups?.value;
}
