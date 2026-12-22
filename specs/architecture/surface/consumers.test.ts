import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    declarations,
    declaredFile,
} from '../../../core/plugin/specs/schema/provision/__setup__/cases.ts';
import { filesOnDisk } from '../../__setup__/files.ts';
import { productFiles } from '../__setup__/syntax.ts';
import { load } from '../__setup__/tree.ts';
import { consumers } from './__setup__/consumers.ts';
import { root } from './__setup__/emit.ts';

const sample = 'core/plugin/consumer.ts';
const example = `import type { Manifest, Service, Cookies, InstalledIf } from './manifest.ts';
export function consume(plugin: Manifest, service: Service, cookies: Cookies, probe: InstalledIf) {
    const { permissions: needed } = plugin;
    const app = plugin.app;
    const key = 'updates';
    return [needed, app?.[key], app?.bundle, plugin.service, service.entry,
        service['cookies'], cookies.domains, cookies.names, probe.script];
}
export const unrelated = (item: { service: string }) => item.service;
`;

describe('consumers', () => {
    test('a new production read needs an effect case before its declaration can stand', () => {
        // Given - all production files and a reader outside the install and update paths
        const files = productFiles(load(filesOnDisk(root)));
        const declared = declarations(readFileSync(join(root, declaredFile), 'utf8'));
        const found = consumers([...files, sample], { [sample]: example }, declared);

        // Then - every declared field is caught on the sample and only validation reads it in production
        expect(
            found
                .filter(({ file }) => file === sample)
                .map(({ claim }) => claim)
                .toSorted(),
        ).toStrictEqual([...declared.keys()].toSorted());
        expect(found.filter(({ file }) => file !== sample)).toStrictEqual([]);
    });
});
