package specs_test

import (
	"bytes"
	"io/fs"
	"os"
	"testing"

	"spwn.sh/store"
)

// invariant: the store the program carries is the folder, byte for byte: every file of a kind is in it with the bytes
// it has here, and it holds no other.
func TestTheStoreTheProgramCarriesIsTheFolderByteForByte(t *testing.T) {
	folder := os.DirFS("../../store")
	carried := map[string]bool{}
	if err := fs.WalkDir(store.Files, ".", func(file string, entry fs.DirEntry, err error) error {
		if err != nil || entry.IsDir() {
			return err
		}
		carried[file] = true
		embedded, err := fs.ReadFile(store.Files, file)
		if err != nil {
			return err
		}
		written, err := fs.ReadFile(folder, file)
		if err != nil {
			return err
		}
		if !bytes.Equal(embedded, written) {
			t.Errorf("%s: the program carries other bytes than the folder holds", file)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	for _, kind := range []string{"agents", "images", "packs", "plugins", "teams", "templates"} {
		if err := fs.WalkDir(folder, kind, func(file string, entry fs.DirEntry, err error) error {
			if err == nil && !entry.IsDir() && !carried[file] {
				t.Errorf("%s: the folder holds it and the program does not carry it", file)
			}
			return err
		}); err != nil {
			t.Fatal(err)
		}
	}
}
