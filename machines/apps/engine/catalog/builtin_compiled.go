//go:build !catalog_yaml

package catalog

// value: the built-in packages, the compiled table's.
func builtinPackages() ([]Placed, error) {
	c, err := builtinCatalog()
	return c.Packages, err
}
