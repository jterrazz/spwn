// value: the engine's own folder of data in a home no proof reaches, the folder of its machines inside it, and its own
// `tart`.
export const data = '/proof/someone/.local/share/spwn-next';
export const guests = `${data}/vms`;
export const binary = `${data}/tart/tart.app/Contents/MacOS/tart`;

// value: where the double of `tart` keeps a guest's configuration, from the home of its machine.
export function laid(name: string): string {
    return `.tart/vms/${name}/config.json`;
}

// value: where `tart` writes a guest's configuration, from the engine's folder of data.
export function configured(name: string): string {
    return `vms/${laid(name).slice('.tart/'.length)}`;
}
