import { wire } from '../../../kernel/schema/schema.ts';

// value: an app of a Mac that a plugin installs by the App Store or an installer package, which Spwn neither updates
// nor removes: its plugin, its name, its version when macOS or the App Store says one, where it comes from, and how a
// person updates and removes it.
export type Apart = {
    readonly plugin: string;
    readonly name: string;
    readonly version?: string;
    readonly from: string;
    readonly update: string;
    readonly remove: string;
};

export const apart = wire.document('PluginApart', {
    plugin: wire.text(),
    name: wire.text(),
    version: wire.sometimes(wire.text()),
    from: wire.text(),
    update: wire.text(),
    remove: wire.text(),
});
