function named(files: Record<string, string>) {
    return Object.fromEntries(
        Object.entries(files).map(([path, url]) => [
            path.slice(path.lastIndexOf('/') + 1, path.lastIndexOf('.')),
            url,
        ]),
    );
}
// invariant: the installed app loads its own artwork under the webview's same-origin policy.
export const icons = named(
    import.meta.glob<string>('./assets/*.svg', {
        eager: true,
        query: '?url',
        import: 'default',
    }),
);
export const imagesUI = named(
    import.meta.glob<string>('./assets/*.webp', {
        eager: true,
        query: '?url',
        import: 'default',
    }),
);
