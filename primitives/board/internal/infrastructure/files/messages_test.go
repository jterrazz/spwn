package files_test

import (
	"context"
	"testing"

	"spwn.sh/primitives/board/contract"
	"spwn.sh/primitives/board/internal/application/gateway"
	"spwn.sh/primitives/board/internal/infrastructure/files"
	"spwn.sh/primitives/board/specs/fake"
	"spwn.sh/primitives/board/specs/gatewaytest"
)

func TestFilesPassThePortSuite(t *testing.T) {
	gatewaytest.Messages(t, func(t *testing.T) (gateway.Messages, string) {
		return files.Messages{Opens: fake.NewFolders("project").Opens}, "project"
	})
}

func TestAChannelIsOneFileOfJSONLinesUnderBoard(t *testing.T) {
	ctx, folders := context.Background(), fake.NewFolders("project")
	for _, text := range []string{"one", "two\nlines"} {
		if err := (files.Messages{Opens: folders.Opens}).Append(ctx, "project", "general", text); err != nil {
			t.Fatal(err)
		}
	}
	folder, _, _ := folders.Opens("project")
	got, err := folder.Read(ctx, "board/general.jsonl", 1<<10)
	if want := "{\"text\":\"one\"}\n{\"text\":\"two\\nlines\"}\n"; err != nil || string(got.Bytes) != want {
		t.Errorf("got %q, %v; want %q", got.Bytes, err, want)
	}
}

// value: a folder where another post lands on a channel right after it is read.
type racer struct {
	contract.Folder
}

func (r racer) opens(string) (contract.Folder, bool, error) { return r, true, nil }

func (r racer) Read(ctx context.Context, name string, most int) (contract.Held, error) {
	held, err := r.Folder.Read(ctx, name, most)
	if err != nil {
		return held, err
	}
	return held, r.Folder.Write(ctx, name, []byte("{\"text\":\"theirs\"}\n"), 0o644, held)
}

func TestAPostOnAChannelThatChangedSinceItWasReadLandsNothing(t *testing.T) {
	ctx, folders := context.Background(), fake.NewFolders("project")
	folder, _, _ := folders.Opens("project")
	racing := racer{Folder: folder}
	if err := (files.Messages{Opens: racing.opens}).Append(ctx, "project", "general", "mine"); err == nil {
		t.Error("a post landed over a channel that changed since it was read")
	}
	got, _ := folder.Read(ctx, "board/general.jsonl", 1<<10)
	if string(got.Bytes) != "{\"text\":\"theirs\"}\n" {
		t.Errorf("the channel holds %q", got.Bytes)
	}
}
