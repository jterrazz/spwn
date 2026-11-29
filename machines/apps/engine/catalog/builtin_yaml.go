//go:build catalog_yaml

package catalog

// value: the built-in catalog read from its files, for `make generate`,
// which compiles the table from them and so builds without it.
func builtinCatalog() (Catalog, error) { return Load(builtin, "packages") }

// value: the built-in packages read from their files alone, so a Machinefile
// that names a program is judged while the catalog is still being loaded.
func builtinPackages() ([]Placed, error) { return Packages(builtin, "packages", BuiltinOrigin) }
