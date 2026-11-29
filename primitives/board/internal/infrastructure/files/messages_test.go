package files_test

import (
	"os"
	"path/filepath"
	"testing"

	"spwn.sh/primitives/board/internal/application/contract"
	"spwn.sh/primitives/board/internal/application/contract/contracttest"
	"spwn.sh/primitives/board/internal/infrastructure/files"
)

func TestFilesPassThePortSuite(t *testing.T) {
	contracttest.Messages(t, func(t *testing.T) (contract.Messages, string) {
		return files.Messages{}, t.TempDir()
	})
}

func TestAChannelIsOneFileOfJSONLinesUnderBoard(t *testing.T) {
	project := t.TempDir()
	for _, text := range []string{"one", "two\nlines"} {
		if err := (files.Messages{}).Append(project, "general", text); err != nil {
			t.Fatal(err)
		}
	}
	got, err := os.ReadFile(filepath.Join(project, "board", "general.jsonl"))
	if want := "{\"text\":\"one\"}\n{\"text\":\"two\\nlines\"}\n"; err != nil || string(got) != want {
		t.Errorf("got %q, %v; want %q", got, err, want)
	}
}
