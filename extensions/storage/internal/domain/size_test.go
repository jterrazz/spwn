package domain_test

import (
	"testing"

	"spwn.sh/extensions/storage/internal/domain"
)

// invariant: a folder `du` says is not there is absent, any other failure or an answer that opens with no number is
// unread, and a size is whole megabytes: a gap is never a zero.
func TestAFolderIsSizedAbsentOrUnreadNeverZeroForAGap(t *testing.T) {
	for _, read := range []struct {
		exit    int
		printed string
		sized   domain.Sized
	}{
		{0, "3072\t.npm/_cacache\n", 3},
		{0, "1\t.npm/_cacache\n", 1},
		{1, "du: cannot access '/home/admin/.npm/_cacache': No such file or directory\n", domain.Absent},
		{1, "du: /Users/admin/.npm/_cacache: No such file or directory\n", domain.Absent},
		{1, "8\t/home/admin/.npm/_cacache\ndu: cannot access '/home/admin/.npm/_cacache/x': No such file or directory\n", domain.Unread},
		{1, "16\t/home/admin/.npm/_cacache\ndu: cannot read directory '/home/admin/.npm/_cacache/x': Permission denied\n", domain.Unread},
		{1, "du: cannot read directory '.npm/_cacache/x': Permission denied\n", domain.Unread},
		{0, "", domain.Unread},
		{0, "total\n", domain.Unread},
		{127, "", domain.Unread},
	} {
		if sized := domain.Size(read.exit, read.printed); sized != read.sized {
			t.Errorf("exit %d printing %q: got %d, want %d", read.exit, read.printed, sized, read.sized)
		}
	}
}

// invariant: a home is the one line a machine printed, a whole clean path; anything else names no home.
func TestAHomeIsOneWholePath(t *testing.T) {
	for printed, want := range map[string]string{
		"/home/admin\n":         "/home/admin",
		"/Users/admin":          "/Users/admin",
		"":                      "",
		"admin\n":               "",
		"/home/admin/../root\n": "",
		"/home/admin\n/root\n":  "",
		"/home/admin/\n":        "",
	} {
		if home, named := domain.Home(printed); home != want || named != (want != "") {
			t.Errorf("%q: got %q, %v", printed, home, named)
		}
	}
}
