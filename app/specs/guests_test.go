package specs_test

import (
	"crypto/sha256"
	"encoding/hex"
	"testing"
	"testing/fstest"

	"spwn.sh/app"
)

func sumOf(bytes string) string {
	sum := sha256.Sum256([]byte(bytes))
	return hex.EncodeToString(sum[:])
}

// invariant: a guest's program is shipped only beside the sum its build recorded, its bytes held to it; one with no
// sum, a sum that differs, or a name that is not `<os>-<arch>` is left out.
func TestAGuestProgramIsShippedOnlyHeldToTheSumItsBuildRecorded(t *testing.T) {
	folder := fstest.MapFS{
		".gitkeep":            {},
		"linux-arm64":         {Data: []byte("linux program")},
		"linux-arm64.sha256":  {Data: []byte(sumOf("linux program") + "\n")},
		"darwin-arm64":        {Data: []byte("darwin program, swapped")},
		"darwin-arm64.sha256": {Data: []byte(sumOf("darwin program") + "\n")},
		"linux-amd64":         {Data: []byte("no sum")},
		"spwn":                {Data: []byte("spwn")},
		"spwn.sha256":         {Data: []byte(sumOf("spwn"))},
	}
	shipped := app.Guests(folder)
	if len(shipped) != 1 || shipped[0].OS != "linux" || shipped[0].Arch != "arm64" || string(shipped[0].Bytes) != "linux program" {
		t.Fatalf("shipped %d programs; want linux-arm64 alone", len(shipped))
	}
}
