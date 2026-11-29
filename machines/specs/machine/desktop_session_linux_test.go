package machine

import (
	"bytes"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

const (
	sessionStart = "# >>> station:desktop-session >>>"
	sessionEnd   = "# <<< station:desktop-session <<<"
	sessionBlock = sessionStart + "\n" +
		`export DISPLAY="${DISPLAY:-:99}"` + "\n" +
		`export DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-unix:path=/run/user/$UID/bus}"` + "\n" +
		sessionEnd + "\n"
)

// value: the run and the undo of the desktop-session package as the binary
// carries them, played in a home of the test's own: sudo, loginctl and
// systemctl are stubs that record their call, id names a user nobody is
// and a runtime folder of the test's, where a socket stands for the user
// manager's, so nothing of the machine is asked or changed.
type session struct {
	t         *testing.T
	home      string
	env       []string
	run, undo string
}

func desktopSession(t *testing.T) *session {
	t.Helper()
	if _, err := os.Stat("/run/user"); err != nil {
		t.Skip("no /run/user here: the package's runtime folder cannot be pointed at the test's")
	}
	all, err := catalog.Builtin()
	if err != nil {
		t.Fatal(err)
	}
	var lines catalog.ShellInstall
	for _, app := range all.Apps {
		if app.Name != "desktop-session" {
			continue
		}
		for _, on := range app.Installs {
			if shell, ok := on.Install.(catalog.ShellInstall); ok {
				lines = shell
			}
		}
	}
	if lines.Line == "" || lines.Undo == "" {
		t.Fatal("the catalogue holds no run and undo for desktop-session")
	}
	home, bin := t.TempDir(), t.TempDir()
	runtime, err := os.MkdirTemp("", "ds")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(runtime) })
	if err = os.MkdirAll(filepath.Join(runtime, "systemd"), 0o700); err != nil {
		t.Fatal(err)
	}
	manager, err := net.Listen("unix", filepath.Join(runtime, "systemd", "private"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = manager.Close() })
	stubs := map[string]string{
		"id":       "#!/bin/sh\ncase \"$1\" in -un) echo nobody-of-this-machine ;; -u) echo \"../..$DS_RUNTIME\" ;; *) exit 97 ;; esac\n",
		"sudo":     "#!/bin/sh\necho \"sudo $*\" >> \"$DS_CALLS\"\n",
		"loginctl": "#!/bin/sh\necho \"loginctl $*\" >> \"$DS_CALLS\"\n",
		"systemctl": "#!/bin/sh\necho \"systemctl $*\" >> \"$DS_CALLS\"\ncase \" $* \" in\n" +
			"*\" show \"*) lp=; [ ! -r /tmp/.X99-lock ] || read -r lp < /tmp/.X99-lock || true; echo \"$lp\" ;;\n" +
			"*\" is-failed \"*) exit 1 ;;\n" +
			"*\" start \"*|*\" restart \"*) [ -z \"${DS_REFUSE_START:-}\" ] || exit 1 ;;\n" +
			"esac\nexit 0\n",
	}
	for name, body := range stubs {
		if err = os.WriteFile(filepath.Join(bin, name), []byte(body), 0o700); err != nil { //nolint:gosec // a stub the test runs.
			t.Fatal(err)
		}
	}
	return &session{t: t, home: home, run: lines.Line, undo: lines.Undo, env: []string{
		"HOME=" + home, "PATH=" + bin + ":/usr/bin:/bin", "DS_RUNTIME=" + runtime, "DS_CALLS=" + filepath.Join(bin, "calls"),
	}}
}

func (s *session) play(script string, env ...string) (said string, err error) {
	s.t.Helper()
	cmd := exec.CommandContext(s.t.Context(), "/bin/bash", "-c", script)
	cmd.Dir, cmd.Env = s.home, slices.Concat(s.env, env)
	var errs bytes.Buffer
	cmd.Stderr = &errs
	err = cmd.Run()
	return errs.String(), err
}

func (s *session) done(script string) {
	s.t.Helper()
	if said, err := s.play(script); err != nil {
		s.t.Fatalf("the script failed: %v\n%s", err, said)
	}
}

func (s *session) refused(script, words string, env ...string) {
	s.t.Helper()
	said, err := s.play(script, env...)
	if err == nil || !strings.Contains(said, words) {
		s.t.Fatalf("the script ended %v and said\n%s\nwant it refused with %q", err, said, words)
	}
}

func (s *session) write(name, text string) {
	s.t.Helper()
	if err := os.WriteFile(filepath.Join(s.home, name), []byte(text), 0o600); err != nil {
		s.t.Fatal(err)
	}
}

func (s *session) holds(name, want string) {
	s.t.Helper()
	got, err := os.ReadFile(filepath.Join(s.home, name))
	if err != nil || string(got) != want {
		s.t.Errorf("~/%s holds %q, %v\nwant %q", name, got, err, want)
	}
}

func (s *session) there(name string) bool {
	_, err := os.Lstat(filepath.Join(s.home, name))
	return err == nil
}

const sessionState = ".local/state/station/desktop-session/linger"

func TestDesktopSessionGivesTheRCFilesBackByteForByte(t *testing.T) {
	s := desktopSession(t)
	s.write(".zshenv", "export A=1\n")
	s.done(s.run)
	s.holds(".zshenv", sessionBlock+"export A=1\n")
	s.holds(".bashrc", sessionBlock)
	s.done(s.undo)
	s.holds(".zshenv", "export A=1\n")
	if s.there(".bashrc") || s.there(sessionState) {
		t.Error("the undo left the ~/.bashrc the run made, or its state")
	}
}

func TestDesktopSessionKeepsAMissingFinalNewlineThroughARewriteOfItsBlock(t *testing.T) {
	s := desktopSession(t)
	s.write(".zshenv", sessionStart+"\nexport DISPLAY=:99\n"+sessionEnd+"\nmine")
	s.write(".bashrc", "mine")
	s.done(s.run)
	s.holds(".zshenv", sessionBlock+"mine")
	s.holds(".bashrc", sessionBlock+"mine")
	s.done(s.undo)
	s.holds(".zshenv", "mine")
	s.holds(".bashrc", "mine")
}

func TestDesktopSessionRefusesARunOverALineOfTheOwnersBetweenItsMarkers(t *testing.T) {
	s := desktopSession(t)
	mine := sessionStart + "\nexport DISPLAY=:99\nexport MINE=1\n" + sessionEnd + "\nalias ll='ls -l'\n"
	s.write(".zshenv", mine)
	s.refused(s.run, ".zshenv holds lines Machines did not write between the two marker lines")
	s.holds(".zshenv", mine)
	if s.there(sessionState) || s.there(".config/systemd/user/station-xvfb.service") || s.there(".bashrc") {
		t.Error("the refused run changed the home")
	}
}

func TestDesktopSessionRefusesAnUndoOverALineOfTheOwnersBetweenItsMarkers(t *testing.T) {
	s := desktopSession(t)
	s.write(".zshenv", "export A=1\n")
	s.done(s.run)
	mine := strings.Replace(sessionBlock, sessionEnd, "export MINE=1\n"+sessionEnd, 1) + "export A=1\n"
	s.write(".zshenv", mine)
	s.refused(s.undo, "the undo would drop them: move them out of the block, and undo again; nothing was removed")
	s.holds(".zshenv", mine)
	s.holds(".bashrc", sessionBlock)
	if !s.there(sessionState) || !s.there(".config/systemd/user/station-xvfb.service") {
		t.Error("the refused undo took something back")
	}
}

func TestDesktopSessionNeverLeavesABlockInAFileTurnedCRLFWithoutAWord(t *testing.T) {
	s := desktopSession(t)
	s.write(".bashrc", "a\nb\n")
	s.done(s.run)
	turned := strings.ReplaceAll(sessionBlock+"a\nb\n", "\n", "\r\n")
	s.write(".bashrc", turned)
	s.refused(s.undo, ".bashrc holds the desktop-session block with lines ending in CRLF")
	s.holds(".bashrc", turned)
	if !s.there(sessionState) {
		t.Error("the refused undo forgot its state")
	}
	s.refused(s.run, ".bashrc holds the desktop-session block with lines ending in CRLF")
	s.holds(".bashrc", turned)
}

func TestDesktopSessionSaysABlockItLeavesBehindALinkOutOfTheHome(t *testing.T) {
	s := desktopSession(t)
	s.done(s.run)
	shared := filepath.Join(t.TempDir(), "zshenv")
	if err := os.WriteFile(shared, []byte(sessionBlock), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.Remove(filepath.Join(s.home, ".zshenv")); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(shared, filepath.Join(s.home, ".zshenv")); err != nil {
		t.Fatal(err)
	}
	s.refused(s.undo, "~/.zshenv is a link Machines does not follow")
	if got, err := os.ReadFile(shared); err != nil || string(got) != sessionBlock {
		t.Errorf("the file out of the home holds %q, %v; want it untouched", got, err)
	}
	if s.there(".bashrc") || s.there(sessionState) || s.there(".config/systemd/user/station-xvfb.service") {
		t.Error("the undo did not take back everything else")
	}
}

func TestDesktopSessionNamesTheRemovalWhenItsScreenDoesNotStart(t *testing.T) {
	s := desktopSession(t)
	s.refused(s.run, "station apps remove desktop-session takes them back", "DS_REFUSE_START=1")
	if !s.there(".config/systemd/user/station-xvfb.service") || s.there(".zshenv") {
		t.Error("want the units left as the sentence says, and no rc file written")
	}
}
