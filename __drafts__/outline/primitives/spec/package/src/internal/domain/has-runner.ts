import type { Finding, Folder } from '../../contract/finding.ts';

/** The rule: a folder that holds specifications holds the runner that runs them, named for the folder. */
export function hasRunner(folder: Folder): Finding | undefined {
    const runner = `${folder.name}.specification.ts`;
    const holdsSpecifications = folder.files.some((file) => file.endsWith('.spec.yaml'));
    if (!holdsSpecifications || folder.files.includes(runner)) {
        return undefined;
    }
    return {
        folder: folder.name,
        repair: `add ${folder.name}/${runner}, the runner of its specifications`,
        rule: 'a-specification-folder-has-its-runner',
    };
}
