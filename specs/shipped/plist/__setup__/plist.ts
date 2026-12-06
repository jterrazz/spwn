import { fileURLToPath } from 'node:url';

const tree = fileURLToPath(new URL('../../../..', import.meta.url));

// value: the template Tauri merges into the bundle's own, and the bundle `build-next.sh` leaves, by their paths.
export const template = `${tree}app/desktop/native/Info.plist`;
export const bundled = `${tree}.artifacts/desktop/target/release/bundle/macos/Spwn Next.app/Contents/Info.plist`;
export const app = `${tree}.artifacts/desktop/target/release/bundle/macos/Spwn Next.app`;
export const program = `${app}/Contents/MacOS/spwn-next`;

// value: the Dock icon's source folder, the sum recorded beside it, the prebuilt catalogue compiled from it, and the
// value: catalogue a bundle carries, by their paths.
export const iconSource = `${tree}app/desktop/native/icons/source/AppIcon.icon`;
export const iconSum = `${tree}app/desktop/native/icons/source/AppIcon.icon.sha256`;
export const catalogue = `${tree}app/desktop/native/icons/Assets.car`;
export const bundledCatalogue = `${app}/Contents/Resources/Assets.car`;

// value: the programs the bundle carries under its resources: its engine, the guard of its root steps, and the command
// value: line the window's terminal and command run (QA-FINAL's N1).
export const engine = `${app}/Contents/Resources/bin/spwn-next`;
export const guard = `${app}/Contents/Resources/bin/spwn-supervise`;
export const commandLine = `${app}/Contents/Resources/bin/spwn`;

// value: a sentence of the window every build draws, the Guide's, and one the demo alone says, of each call it
// value: acknowledges: the first proves the page is read in the program, the second that no demo is there.
export const everySaid = 'Nothing here is forced: skip any step and Spwn still runs.';
export const demoSaid = 'Acknowledged by the demo, and wired to nothing';

// value: the sentence macOS shows in the Local Network prompt of Spwn Next (plan amendment 131).
export const sentence = 'Spwn Next connects to the machines it runs on this Mac.';

// value: the string a property list in XML holds under a key, none when it holds no such key.
export function stringOf(plist: string, key: string): string | undefined {
    const escaped = key.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
    return new RegExp(`<key>${escaped}</key>\\s*<string>(?<value>[^<]*)</string>`, 'u').exec(plist)
        ?.groups?.value;
}
