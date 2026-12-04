import { document as manifest } from '../../../../core/plugin/manifest.ts';
import { brickOf } from '../place.ts';
import type { Rule } from '../rule.ts';
import type { Tree } from '../tree.ts';
import { entryPaths } from './store.ts';

// value: the one file of code beside the document of a plugin, which answers the settings that need a procedure.
const effectFile = 'effect.ts';

function kindOf(entryPath: string): string {
    const folder = entryPath.slice(0, Math.max(0, entryPath.lastIndexOf('/')));
    return folder.slice(folder.lastIndexOf('/') + 1);
}

// value: every plugin of a source, by its path without `.yaml`; an extension's own plugins are its own to read.
function pluginPaths(tree: Tree): readonly string[] {
    return entryPaths(tree).filter(
        (entryPath) =>
            kindOf(entryPath) === 'plugins' &&
            tree.bricks.get(brickOf(tree, entryPath))?.extension !== true,
    );
}

function judged(tree: Tree, pluginPath: string): readonly string[] {
    const file = `${pluginPath}.yaml`;
    const raw = tree.files.read(file);
    if (raw === undefined) {
        return ['it has no document'];
    }
    const [read, , refusals] = manifest.parse(file, raw);
    if (refusals.length > 0 || read === undefined) {
        return refusals.error().split('\n');
    }
    const held = tree.files.read(`${pluginPath}/${effectFile}`) !== undefined;
    const says = (read.settings ?? []).some((setting) => setting.effect);
    if (says && !held) {
        return [
            `${file}: a setting says \`effect: true\`, and the folder beside it holds no \`${effectFile}\``,
        ];
    }
    if (!says && held) {
        return [
            `${pluginPath}/${effectFile}: an effect no setting of the manifest declares with \`effect: true\``,
        ];
    }
    return [];
}

// invariant: the document of a plugin is a manifest of the plugin API and nothing more: it is read whole by the one
// description of the API, every refusal said with its line and its column, it is named by its file, and its settings
// say they have an effect exactly when the folder beside it holds one.
export const manifests: Rule = {
    check: (tree) => pluginPaths(tree).flatMap((pluginPath) => judged(tree, pluginPath)),
    id: 'S-08',
    name: 'the document of a plugin is a manifest of the plugin API',
    protects:
        'what a plugin may hold and declare is a closed list of contribution points, the keys the manifest of the plugin API describes: a key it does not describe is refused with its line, its column and the nearest key, a manifest says its kind and no number, and a setting says it has an effect exactly when the folder holds one',
};
