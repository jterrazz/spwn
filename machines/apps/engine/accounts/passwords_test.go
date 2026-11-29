package accounts_test

import (
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/accounts"
	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

func TestThePasswordsVerdictCountsWhatIsGranted(t *testing.T) {
	granted := accounts.VaultEntry{ID: "a", Grants: []accounts.VaultGrant{{To: "linux-1"}, {To: "linux-2"}}}
	kept := accounts.VaultEntry{ID: "b"}
	for name, c := range map[string]struct {
		entries []accounts.VaultEntry
		want    string
	}{
		"none":            {nil, "No password kept yet"},
		"one entry twice": {[]accounts.VaultEntry{granted, kept}, "2 kept, 1 granted"},
		"none granted":    {[]accounts.VaultEntry{kept}, "1 kept, 0 granted"},
	} {
		if got := accounts.SummarizeVault(c.entries).Sentence; got != c.want {
			t.Errorf("%s: %q; want %q", name, got, c.want)
		}
	}
}

func TestTheVaultHeadSaysUnderItsCountThatAValueNeverLeavesTheKeychain(t *testing.T) {
	for name, entries := range map[string][]accounts.VaultEntry{"none": nil, "some": {{}}} {
		if got := accounts.SummarizeVault(entries).Line; got != "a value never leaves this Mac's Keychain to be shown" {
			t.Errorf("%s: line %q", name, got)
		}
	}
}

func TestEveryProgramStationSignsInHasAWayInAndOutOfAVM(t *testing.T) {
	for _, p := range accounts.Programs() {
		d, ok := p.Delivery()
		if !ok {
			t.Fatalf("%s has no delivery", p)
		}
		if (len(d.Env) == 0) == (d.Inject == "" || d.Remove == "") {
			t.Errorf("%s: an environment variable or both lines, never neither nor both: %+v", p, d)
		}
	}
}

func TestARemovalSaysAnEnvironmentFileProgramLeavesNewShellsOnly(t *testing.T) {
	for _, d := range catalog.Deliveries() {
		got := accounts.RevokedSentence(accounts.Program(d.Program))
		if strings.Contains(got, "New shells no longer see it") != (len(d.Env) > 0) {
			t.Errorf("%s (variables %v): %q", d.Program, d.Env, got)
		}
	}
}

func TestAnEntryCountsWhatItsRemovalEnds(t *testing.T) {
	machine := accounts.VaultGrant{To: "linux-1"}
	other := accounts.VaultGrant{To: "linux-2"}
	for name, c := range map[string]struct {
		grants []accounts.VaultGrant
		reach  accounts.EntryReach
		want   string
	}{
		"none":        {nil, accounts.ReachNotGranted, "Nothing else ends"},
		"one machine": {[]accounts.VaultGrant{machine}, accounts.ReachGranted, "Its grants end: 1 machine"},
		"machines":    {[]accounts.VaultGrant{machine, other}, accounts.ReachGranted, "Its grants end: 2 machines"},
	} {
		got := accounts.DescribeEntry(accounts.VaultEntry{Grants: c.grants})
		if got.RemoveSentence != c.want || got.Reach != c.reach {
			t.Errorf("%s: %q, %q; want %q, %q", name, got.RemoveSentence, got.Reach, c.want, c.reach)
		}
	}
}

func TestEveryProgramStationSignsInNamesTheVariableThatMovesItsStore(t *testing.T) {
	for _, p := range accounts.Programs() {
		if d, _ := p.Delivery(); d.Store == "" {
			t.Errorf("%s names no store variable", p)
		}
	}
}
