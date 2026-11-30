package specs_test

import (
	"errors"
	"fmt"
	"os"
	"os/user"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

// value: the environment a run of the built program is handed, written whole: the search path of the proof, a home
// made for the run with every folder the system gives a program inside it, and what the story adds. Nothing else of
// the proof's own environment reaches the program: no home, no folder of its own, no agent of keys.
func apart(home string, adds ...string) []string {
	return append([]string{"PATH=" + os.Getenv("PATH"), "HOME=" + home, "XDG_CONFIG_HOME=" + home + "/config",
		"XDG_DATA_HOME=" + home + "/data", "XDG_STATE_HOME=" + home + "/state", "XDG_CACHE_HOME=" + home + "/cache"}, adds...)
}

// value: the variables that lead a program out of the home it is handed, to the keys or the folders of whoever runs
// the proof.
var leading = []string{"SSH_AUTH_SOCK", "SSH_AGENT_PID", "GNUPGHOME", "SPWN_HOME", "TMPDIR"}

// invariant: a run of the built program never reaches the home of whoever runs the proof, its `~/.spwn`, its
// `~/.ssh` or its keychain, which a home holds. It is refused unless its environment is written whole, names one home
// that lies in the temporary folder of the proof and is none of the real ones, keeps every folder of the system
// inside that home, and carries no variable that leads out of it.
func homeless(env []string) error {
	if env == nil {
		return errors.New("the run inherits the environment of the proof, and with it its home")
	}
	var homes []string
	for _, pair := range env {
		if name, value, _ := strings.Cut(pair, "="); name == "HOME" {
			homes = append(homes, value)
		}
	}
	if len(homes) != 1 {
		return fmt.Errorf("the run names %d homes, and a run names one, made for it", len(homes))
	}
	home, err := resolved(homes[0])
	if err != nil {
		return fmt.Errorf("the home of the run, %s, does not resolve: %w", homes[0], err)
	}
	for _, own := range ownHomes() {
		if home == own {
			return fmt.Errorf("the home of the run, %s, is the real home of whoever runs the proof", homes[0])
		}
	}
	temporary, err := resolved(os.TempDir())
	if err != nil {
		return err
	}
	if !within(home, temporary) {
		return fmt.Errorf("the home of the run, %s, is not in the temporary folder of the proof, %s", homes[0], temporary)
	}
	for _, pair := range env {
		name, value, _ := strings.Cut(pair, "=")
		switch {
		case slices.Contains(leading, name):
			return fmt.Errorf("the run carries %s, which leads out of its home", name)
		case strings.HasPrefix(name, "XDG_"):
			if folder, err := resolved(value); err != nil || !within(folder, home) {
				return fmt.Errorf("the run keeps %s at %s, outside its home", name, value)
			}
		}
	}
	return nil
}

// value: the homes of whoever runs the proof: the one its environment names and the one the system declares.
func ownHomes() []string {
	var homes []string
	if home, err := os.UserHomeDir(); err == nil {
		homes = append(homes, home)
	}
	if who, err := user.Current(); err == nil && who.HomeDir != "" {
		homes = append(homes, who.HomeDir)
	}
	for i, home := range homes {
		if at, err := resolved(home); err == nil {
			homes[i] = at
		}
	}
	return homes
}

func resolved(folder string) (string, error) {
	at, err := filepath.EvalSymlinks(folder)
	if errors.Is(err, os.ErrNotExist) {
		parent, err := resolved(filepath.Dir(folder))
		return filepath.Join(parent, filepath.Base(folder)), err
	}
	return at, err
}

func within(folder, root string) bool {
	relative, err := filepath.Rel(root, folder)
	return err == nil && relative != ".." && !strings.HasPrefix(relative, "../")
}

// invariant: the guard refuses every environment that reaches the real home, and passes the one a story is handed.
func TestARunNeverReachesTheRealHome(t *testing.T) {
	made := t.TempDir()
	own := ownHomes()
	if len(own) == 0 {
		t.Fatal("the proof finds no home of its own to keep the runs out of")
	}
	for _, c := range []struct {
		does string
		env  []string
		ok   bool
	}{
		{"the environment of the proof, inherited", nil, false},
		{"the environment of the proof, written out", os.Environ(), false},
		{"the real home, named", []string{"PATH=/bin", "HOME=" + own[0]}, false},
		{"the real home, through a link", []string{"PATH=/bin", "HOME=" + link(t, own[0])}, false},
		{"no home", []string{"PATH=/bin"}, false},
		{"two homes, the last of which a program reads", []string{"HOME=" + made, "HOME=" + own[0]}, false},
		{"a home outside the temporary folder", []string{"HOME=/"}, false},
		{"a folder of the system outside the home", append(apart(made), "XDG_CONFIG_HOME="+own[0]+"/.config"), false},
		{"the agent of keys of the proof", apart(made, "SSH_AUTH_SOCK=/tmp/agent.sock"), false},
		{"the home a story is handed", apart(made, "SPWN_ENGINE_HYPERVISOR=/bin/true"), true},
	} {
		if err := homeless(c.env); (err == nil) != c.ok {
			t.Errorf("%s: %v, want passed %t", c.does, err, c.ok)
		}
	}
}

func link(t *testing.T, to string) string {
	t.Helper()
	at := filepath.Join(t.TempDir(), "home")
	if err := os.Symlink(to, at); err != nil {
		t.Fatal(err)
	}
	return at
}
