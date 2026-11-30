package local

import (
	"os/user"
	"path/filepath"
)

// invariant: the home of the account is the one the system's list of users holds for the process's own user,
// whole and written clean; a directory that cannot be read, or a home that is not whole, is none.
func Account() string {
	account, err := user.Current()
	if err != nil || !filepath.IsAbs(account.HomeDir) || filepath.Clean(account.HomeDir) != account.HomeDir {
		return ""
	}
	return account.HomeDir
}
