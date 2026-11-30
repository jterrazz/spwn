package specs_test

import (
	"strings"
	"testing"

	"spwn.sh/core/machine/setting"
)

// value: an owner's own ssh configuration as he keeps it: a host of his, a `Host *` of his, a comment, a blank line,
// and no end of line after his last line.
const hisConfig = "# mine\nHost build-box\n  HostName 10.0.0.9\n\nHost *\n  ForwardAgent yes\n  IdentityFile ~/.ssh/id_ed25519"

// invariant: Spwn's block in the owner's ssh configuration is three lines led first: its begin marker, the one
// Include of Spwn's own file, its end marker; every byte of his follows, the same bytes. Led again it is the same file,
// and taken back, as an uninstall takes it, the file is his bytes again, whole.
func TestTheOwnersSSHConfigurationKeepsEveryByteAroundSpwnsBlock(t *testing.T) {
	lead, unlead := setting.Lead("ssh", "include", "#")
	body := `Include "/Users/him/.local/state/spwn-next/ssh/config"`
	for name, his := range map[string]string{
		"his file":             hisConfig,
		"his file, ended":      hisConfig + "\n",
		"his file, empty":      "",
		"his file, CRLF lines": strings.ReplaceAll(hisConfig, "\n", "\r\n"),
	} {
		t.Run(name, func(t *testing.T) {
			led, err := lead(his, body)
			if err != nil {
				t.Fatal(err)
			}
			lines := strings.SplitAfterN(led, "\n", 4)
			if len(lines) < 3 || lines[1] != body+"\n" || !strings.HasPrefix(lines[0], "#") || !strings.HasPrefix(lines[2], "#") {
				t.Fatalf("the file led %q; want three lines first: a marker, %q, a marker", led, body)
			}
			rest := ""
			if len(lines) == 4 {
				rest = lines[3]
			}
			if rest != his {
				t.Errorf("after the block the file holds %q; want his bytes %q", rest, his)
			}
			again, err := lead(led, body)
			if err != nil || again != led {
				t.Errorf("led again the file is %q (%v); want the same bytes", again, err)
			}
			taken, err := unlead(led, body)
			if err != nil || taken != his {
				t.Errorf("taken back the file is %q (%v); want his bytes %q", taken, err, his)
			}
		})
	}
}
