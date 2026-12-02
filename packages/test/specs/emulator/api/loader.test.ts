describe('loader', () => {
    test("the loader exports the package's data alone, and nothing that seals a value handed in", async () => {
        // Given - every name the loader of the package's data exports
        const loader = await import('../../__setup__/data.ts');

        // Then - it is the package's data, which reads no file at a path it is handed
        expect([
            Object.keys(loader),
            Object.keys(loader).filter((name) => /seal|memory|load|read|folder/iu.test(name)),
        ]).toStrictEqual([['packageData'], []]);
    });
});
