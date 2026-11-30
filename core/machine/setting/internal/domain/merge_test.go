package domain_test

import (
	"encoding/json"
	"slices"
	"testing"

	"spwn.sh/core/machine/setting/internal/domain"
)

// value: the owner's file, two spaces deep, with keys in an order of his.
const his = `{
  "theme": "dark",
  "hooks": {
    "PreToolUse": "his-hook"
  },
  "editor": {
    "tabSize": 4
  }
}
`

const fragment = `{"hooks":{"PreToolUse":"spwn-hook","Stop":"rtk"},"editor":{"tabSize":2,"rulers":[80]},"telemetry":{"off":true}}`

// invariant: a merge adds what the file does not hold, in one write, every key in its place, and keeps every value of
// the owner's; the taking back gives him his file again, byte for byte.
func TestAMergeKeepsTheOwnersTreeAndTheTakingBackGivesBackHisFile(t *testing.T) {
	merged, wrote, kept, err := domain.Merge([]byte(his), []byte(fragment), nil)
	if err != nil {
		t.Fatal(err)
	}
	want := `{
  "theme": "dark",
  "hooks": {
    "PreToolUse": "his-hook",
    "Stop": "rtk"
  },
  "editor": {
    "tabSize": 4,
    "rulers": [
      80
    ]
  },
  "telemetry": {
    "off": true
  }
}
`
	if string(merged) != want {
		t.Errorf("merged:\n%s\nwant\n%s", merged, want)
	}
	if want := []domain.Kept{{Path: "hooks.PreToolUse", Whose: domain.Owner}, {Path: "editor.tabSize", Whose: domain.Owner}}; !slices.Equal(kept, want) {
		t.Errorf("kept %v, want %v", kept, want)
	}
	back, edited, err := domain.Unmerge(merged, wrote)
	if err != nil || len(edited) > 0 || string(back) != his {
		t.Errorf("taken back: %v, edited %v:\n%s", err, edited, back)
	}
}

// invariant: a value the owner put where a merge made a container is his: the container stays after the taking back,
// and stays his after the next merge and its taking back.
func TestAValueTheOwnerPutInAContainerAMergeMadeIsHis(t *testing.T) {
	merged, wrote, _, err := domain.Merge([]byte("{}\n"), []byte(`{"telemetry":{"off":true}}`), nil)
	if err != nil {
		t.Fatal(err)
	}
	his := []byte(`{"telemetry":{"off":true,"mine":1}}`)
	back, _, err := domain.Unmerge(his, wrote)
	if want := "{\n  \"telemetry\": {\n    \"mine\": 1\n  }\n}\n"; err != nil || string(back) != want {
		t.Fatalf("taken back: %v\n%s\nwant\n%s\n(merged %s)", err, back, want, merged)
	}
	again, wrote, _, _ := domain.Merge(back, []byte(`{"telemetry":{"off":true}}`), nil)
	if again, _, _ := domain.Unmerge(again, wrote); string(again) != string(back) {
		t.Errorf("the second taking back:\n%s\nwant\n%s", again, back)
	}
}

// invariant: the taking back leaves a value edited since the merge wrote it, and says it by its path.
func TestTheTakingBackSaysAValueEditedSince(t *testing.T) {
	_, wrote, _, _ := domain.Merge(nil, []byte(`{"hooks":{"Stop":"rtk"}}`), nil)
	back, edited, err := domain.Unmerge([]byte(`{"hooks":{"Stop":"his"}}`), wrote)
	if err != nil || !slices.Equal(edited, []string{"hooks.Stop"}) || string(back) != "{\n  \"hooks\": {\n    \"Stop\": \"his\"\n  }\n}\n" {
		t.Errorf("%v, edited %v:\n%s", err, edited, back)
	}
}

// invariant: a value another setting wrote is said to be that setting's, and never the owner's.
func TestAValueAnotherSettingHoldsIsNamedItsAndNeverTheOwners(t *testing.T) {
	_, theirs, _, _ := domain.Merge(nil, []byte(`{"hooks":{"Stop":"rtk"}}`), nil)
	file, _, _, _ := domain.Merge(nil, []byte(`{"hooks":{"Stop":"rtk"}}`), nil)
	_, _, kept, err := domain.Merge(file, []byte(`{"hooks":{"Stop":"other"}}`), map[string][]domain.Entry{"rtk-hook": theirs})
	if want := []domain.Kept{{Path: "hooks.Stop", Whose: "rtk-hook's"}}; err != nil || !slices.Equal(kept, want) {
		t.Errorf("kept %v, %v; want %v", kept, err, want)
	}
}

// invariant: a key whose shape the fragment changes keeps what the owner put in it.
func TestAFragmentThatChangesAKeysShapeLeavesWhatTheOwnerPutInIt(t *testing.T) {
	merged, wrote, kept, err := domain.Merge([]byte(`{"hooks":"his"}`), []byte(`{"hooks":{"Stop":"rtk"}}`), nil)
	if err != nil || string(merged) != "{\n  \"hooks\": \"his\"\n}\n" || len(wrote) != 0 || len(kept) != 1 {
		t.Errorf("%v, wrote %v, kept %v:\n%s", err, wrote, kept, merged)
	}
}

// invariant: a file that holds no object is refused for what it is, and so is a fragment.
func TestAFileThatHoldsNoObjectIsRefused(t *testing.T) {
	for file, want := range map[string]string{`[1]`: "holds no object", `{`: "is no JSON: unexpected end of JSON input"} {
		if _, _, _, err := domain.Merge([]byte(file), []byte(`{}`), nil); err == nil || err.Error() != want {
			t.Errorf("%s: %v, want %s", file, err, want)
		}
	}
	if _, _, _, err := domain.Merge(nil, []byte(`"x"`), nil); err == nil || err.Error() != "the fragment holds no object" {
		t.Errorf("a fragment of no object: %v", err)
	}
}

// invariant: what a merge wrote is a record a store keeps as JSON, and reads back the same.
func TestWhatAMergeWroteIsKeptAsJSON(t *testing.T) {
	_, wrote, _, _ := domain.Merge(nil, []byte(fragment), nil)
	raw, err := json.Marshal(wrote)
	if err != nil {
		t.Fatal(err)
	}
	var read []domain.Entry
	if err := json.Unmarshal(raw, &read); err != nil || len(read) != len(wrote) {
		t.Errorf("read back %v, %v", read, err)
	}
}
