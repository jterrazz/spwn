package plugin

import (
	"os"
	"path/filepath"
	"strings"

	"spwn.sh/primitives/quality"
)

// value: the debts a baseline file names; none when no file is named.
func baseline(file string) (quality.Debts, error) {
	if file == "" {
		return quality.Debts{}, nil
	}
	raw, err := os.ReadFile(file)
	if err != nil {
		return nil, err
	}
	return quality.Owed(string(raw))
}

// value: a file of a finding as the baseline writes it, from the root of the repository: the baseline names its files
// from there, and the linter hands them whole.
func relative(file string) string {
	root, err := os.Getwd()
	if err != nil {
		return file
	}
	if at, cut := strings.CutPrefix(file, root+string(filepath.Separator)); cut {
		return filepath.ToSlash(at)
	}
	return file
}
