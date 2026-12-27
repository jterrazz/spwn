import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { iconSource, iconSum } from './__setup__/plist.ts';

// value: the sha256 of a file's bytes.
function sumOf(file: string): string {
    return createHash('sha256').update(readFileSync(file)).digest('hex');
}

// value: the paths of every file under a folder, each starting `./`, in byte order.
function filesUnder(folder: string, from = '.'): string[] {
    return readdirSync(join(folder, from), { withFileTypes: true })
        .flatMap((entry) =>
            entry.isDirectory()
                ? filesUnder(folder, `${from}/${entry.name}`)
                : [`${from}/${entry.name}`],
        )
        .toSorted();
}

// value: the sum `cd AppIcon.icon && find . -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256` prints.
function sourceSum(): string {
    const listing = filesUnder(iconSource)
        .map((file) => `${sumOf(join(iconSource, file))}  ${file}\n`)
        .join('');
    return createHash('sha256').update(listing).digest('hex');
}

describe('icon', () => {
    // invariant: Assets.car is compiled from AppIcon.icon by actool, which only Xcode has, and the build VM has none:
    // the catalogue is committed prebuilt, so the source and its recorded sum must move with it.
    test('the source folder AppIcon.icon is the one the committed Assets.car was compiled from', () => {
        // Given - the sum recorded when Assets.car was compiled
        const recorded = readFileSync(iconSum, 'utf8').trim();

        // Then - the source folder still hashes to it; a difference means the source changed and the catalogue did not
        expect(
            sourceSum(),
            'AppIcon.icon changed without Assets.car: recompile it on domekitchen-macos (actool --compile out --app-icon AppIcon --platform macosx --minimum-deployment-target 26.0 --output-partial-info-plist p.plist AppIcon.icon), copy out/Assets.car to apps/desktop/native/icons/, and record the sum `cd AppIcon.icon && find . -type f | LC_ALL=C sort | xargs shasum -a 256 | shasum -a 256` in AppIcon.icon.sha256',
        ).toBe(recorded);
    });
});
