package catalog_test

import (
	"io/fs"
	"path"
	"strings"
	"testing"

	"github.com/jterrazz/studio-station/apps/engine/catalog"
)

func TestTheBuiltInImagesAreTheFourBases(t *testing.T) {
	c, err := catalog.Assemble(nil)
	if err != nil {
		t.Fatal(err)
	}
	for name, kind := range map[string]catalog.MachineKind{"base-ubuntu": catalog.Linux, "base-debian": catalog.Linux, "base-macos": catalog.MacOS, "base-macos-xcode": catalog.MacOS} {
		if img, ok := c.Image(name); !ok || img.Machinefile != name || img.Kind != kind {
			t.Errorf("%s: %+v %v, want the built-in %s image made from its own Machinefile", name, img, ok, kind)
		}
	}
	if len(c.Images) != 4 {
		t.Errorf("%d built-in images, want the four bases", len(c.Images))
	}
	for name, want := range map[string][2]string{"base-ubuntu": {"ubuntu", "24.04"}, "base-debian": {"debian", "13"}, "base-macos": {"macos", "26.6.2"}, "base-macos-xcode": {"macos", "26.6.2"}} {
		img, _ := c.Image(name)
		if got := [2]string{string(img.Distro), img.DistroVersion}; got != want {
			t.Errorf("%s is %v, want the distro %v, its version its Machinefile's", name, got, want)
		}
	}
	for _, old := range []string{"linux", "station-linux", "macos"} {
		if img, ok := c.Image(old); ok {
			t.Errorf("%s names %s, want no image", old, img.Name)
		}
	}
}

func TestATemplateIsBuiltWithThePlumbingOfItsSystem(t *testing.T) {
	c, err := catalog.Assemble(nil)
	if err != nil {
		t.Fatal(err)
	}
	for os, want := range map[catalog.OS]string{catalog.OSUbuntu: "base-ubuntu", "": "base-ubuntu", catalog.OSDebian: "base-debian", catalog.OSMacOS: ""} {
		img, ok := c.RecipeFor(os)
		if img.Name != want || ok != (want != "") {
			t.Errorf("the recipe for %q is %q %v; want %q", os, img.Name, ok, want)
		}
	}
}

func TestAFetchOnlyBaseIsPinnedByDigest(t *testing.T) {
	c, err := catalog.Assemble(nil)
	if err != nil {
		t.Fatal(err)
	}
	fetched := 0
	for _, img := range c.Images {
		if !c.FetchedOnly(img.Name) {
			continue
		}
		fetched++
		file := path.Join("machines", img.Machinefile+catalog.MachinefileSuffix)
		body, err := fs.ReadFile(catalog.BuiltinFiles(), file)
		if err != nil {
			t.Fatal(err)
		}
		mf, err := catalog.DecodeMachinefile(file, body)
		if err != nil {
			t.Fatal(err)
		}
		if from := mf.VM.Image.From; !catalog.PinnedByDigest(from) || img.Upstream != from {
			t.Errorf("%s is fetched from %q and carries the upstream %q, want its Machinefile's, pinned by digest", img.Name, from, img.Upstream)
		}
		if got, ok := c.FetchedFrom(img.Upstream); !ok || got.Name != img.Name {
			t.Errorf("the image fetched from %s's pin is %q %v, want %s", img.Name, got.Name, ok, img.Name)
		}
		if got, ok := c.FetchedFor(catalog.OS(img.Distro)); !ok || got.Distro != img.Distro || !c.FetchedOnly(got.Name) {
			t.Errorf("the image fetched for %s is %q %v, want one of its system", img.Distro, got.Name, ok)
		}
		if img.DistroVersion == "" {
			t.Errorf("%s says no system.version, want the pinned image's version", img.Name)
		}
	}
	if fetched != 2 {
		t.Errorf("%d built-in images are fetched only, want base-macos and base-macos-xcode", fetched)
	}
	if got, _ := c.FetchedFor(catalog.OSMacOS); got.Name != catalog.MacOSImage {
		t.Errorf("a macOS Machinefile that names another disk is told to extend %q, want the plain %s", got.Name, catalog.MacOSImage)
	}
	macos, _ := c.Image(catalog.MacOSImage)
	xcode, _ := c.Image(catalog.MacOSXcodeImage)
	if xcode.Upstream == macos.Upstream || xcode.FirstLogin != macos.FirstLogin {
		t.Errorf("base-macos-xcode is fetched from %q and locked by %q, want its own pin and base-macos's lockdown", xcode.Upstream, xcode.FirstLogin)
	}
}

func TestOnlyAFetchedBasesOwnPinNamesIt(t *testing.T) {
	c, err := catalog.Assemble(nil)
	if err != nil {
		t.Fatal(err)
	}
	macos, _ := c.Image(catalog.MacOSImage)
	name, _, _ := strings.Cut(macos.Upstream, "@")
	refused := []string{"", name, name + ":latest", name + "@sha256:" + strings.Repeat("0", 64), strings.ToUpper(macos.Upstream), macos.Upstream + " "}
	for _, img := range c.Images {
		if !c.FetchedOnly(img.Name) {
			refused = append(refused, img.Upstream)
		}
	}
	for _, ref := range refused {
		if got, ok := c.FetchedFrom(ref); ok {
			t.Errorf("%q names the fetched image %s, want none", ref, got.Name)
		}
	}
	tagged := catalog.Catalog{Images: []catalog.Image{{Name: "tagged", Upstream: name + ":latest"}}}
	if got, ok := tagged.FetchedFrom(name + ":latest"); ok {
		t.Errorf("a tag names the fetched image %s, want none: a tag may move", got.Name)
	}
	if got, ok := c.FetchedFor(""); ok {
		t.Errorf("no system names the fetched image %s, want none", got.Name)
	}
	if got, ok := c.FetchedFor(catalog.OSUbuntu); ok {
		t.Errorf("ubuntu names the fetched image %s, want none", got.Name)
	}
}

func TestAFetchOnlyBaseCarriesTheFirstLoginThatPutsStationsKeyIn(t *testing.T) {
	c, err := catalog.Assemble(nil)
	if err != nil {
		t.Fatal(err)
	}
	for _, img := range c.Images {
		if c.FetchedOnly(img.Name) != (img.FirstLogin != "") {
			t.Errorf("%s: fetched only %v, first login %q; want a first login exactly when it is fetched only", img.Name, c.FetchedOnly(img.Name), img.FirstLogin)
			continue
		}
		if img.FirstLogin == "" {
			continue
		}
		script, err := fs.ReadFile(catalog.Recipes, img.FirstLogin)
		if err != nil {
			t.Fatal(err)
		}
		lockdownPutsTheKeyInLastAndItsMarkerAfterIt(t, img.Name, string(script))
		lockdownClosesTheImageBeforeAnythingElse(t, img.Name, string(script))
	}
}

func lockdownClosesTheImageBeforeAnythingElse(t *testing.T, name, script string) {
	t.Helper()
	checked := strings.Index(script, `= "$BIN_SHA256" ]`)
	if checked < 0 {
		t.Fatalf("%s's first login never checks its binary", name)
	}
	firstOther := len(script)
	for _, after := range []string{"/usr/local/bin/station", "/etc/sudoers.d/60-station-user", "ssh-keygen -A"} {
		at := strings.Index(script, after)
		if at < 0 {
			t.Fatalf("%s's first login lacks %q", name, after)
		}
		firstOther = min(firstOther, at)
	}
	for _, step := range []string{
		"PasswordAuthentication no",
		"KbdInteractiveAuthentication no",
		"PermitRootLogin no",
		"autoLoginUser",
		"rm -f /etc/kcpassword",
		"/bin/launchctl disable system/com.apple.screensharing",
		"/bin/launchctl bootout system/com.apple.screensharing",
		"/bin/rm -f /Library/Preferences/com.apple.VNCSettings.txt",
		`-passwd "/Users/$LOGIN_USER"`,
		`/bin/rm -f "$home/Library/Keychains/login.keychain-db" "$home/Library/Keychains/login.keychain"`,
		`: > "$home/.ssh/authorized_keys"`,
		`/bin/rm -f "$home/.ssh/authorized_keys2"`,
		"/bin/rm -f /var/root/.ssh/authorized_keys /var/root/.ssh/authorized_keys2",
	} {
		at := strings.Index(script, step)
		switch {
		case at < 0:
			t.Errorf("%s's first login lacks %q", name, step)
		case at < checked:
			t.Errorf("%s's first login runs %q before it checks its binary", name, step)
		case at > firstOther:
			t.Errorf("%s's first login sets the guest up before %q: a failure between leaves the image's login open", name, step)
		}
	}
	lock := strings.Index(script, "/etc/ssh/sshd_config.d/000-station.conf")
	account := strings.Index(script, `/usr/bin/id "$LOGIN_USER" >/dev/null 2>&1 || {`)
	if account < 0 || account < checked || account > lock {
		t.Errorf("%s's first login does not refuse an image without its account before it locks anything", name)
	}
	for _, made := range []string{"sysadminctl", "-addUser", "createhomedir", "useradd", "VM_USER", "dscl . -create"} {
		if strings.Contains(script, made) {
			t.Errorf("%s's first login holds %q: it makes no user, the image's account is the VM's", name, made)
		}
	}
	ours := strings.Index(script, `/bin/mv -f "$rule" /etc/sudoers.d/60-station-user`)
	theirs := strings.Index(script, `/bin/rm -f "/etc/sudoers.d/$LOGIN_USER-nopasswd"`)
	read := strings.Index(script, `/usr/bin/sudo -u "$LOGIN_USER" /usr/bin/sudo -k -n true || {`)
	if ours < 0 || theirs < ours || read < theirs {
		t.Errorf("%s's first login does not put station's sudo rule in (%d), then remove the image's (%d), then check sudo asks no password (%d): a run cut between could not run again", name, ours, theirs, read)
	}
	if rule := `echo "$LOGIN_USER ALL=(ALL) NOPASSWD:ALL" > "$rule"`; !strings.Contains(script, rule) {
		t.Errorf("%s's first login lacks %q, station's own sudo rule", name, rule)
	}
	for _, step := range []string{
		"/usr/sbin/chown root:wheel /usr/local/bin",
		"/bin/chmod 0755 /usr/local/bin",
		`/usr/sbin/visudo -cf "$rule"`,
		`/bin/mv -f "$rule" /etc/sudoers.d/60-station-user`,
	} {
		if !strings.Contains(script, step) {
			t.Errorf("%s's first login lacks %q", name, step)
		}
	}
	if strings.Contains(script, "> /etc/sudoers.d/60-station-user") {
		t.Errorf("%s's first login writes its sudo rule in place, read by sudo before visudo checked it", name)
	}
}

func lockdownPutsTheKeyInLastAndItsMarkerAfterIt(t *testing.T, name, script string) {
	t.Helper()
	key := strings.Index(script, `"$IMAGE_KEY" > "$home/.ssh/authorized_keys"`)
	marker := strings.Index(script, `: > "$marker"`)
	if key < 0 || marker < 0 {
		t.Fatalf("%s's first login writes no key (%d) or no marker (%d)", name, key, marker)
	}
	for _, step := range []string{
		"rm -f /etc/kcpassword",
		"/bin/launchctl disable system/com.apple.screensharing",
		"/bin/launchctl bootout system/com.apple.screensharing",
		"/bin/rm -f /Library/Preferences/com.apple.VNCSettings.txt",
		`-passwd "/Users/$LOGIN_USER"`,
		`: > "$home/.ssh/authorized_keys"`,
		`rm -f "/etc/sudoers.d/$LOGIN_USER-nopasswd"`,
		`/bin/mv -f "$rule" /etc/sudoers.d/60-station-user`,
		"autoLoginUser 2>/dev/null || true",
		`[ -z "$(/usr/bin/defaults read /Library/Preferences/com.apple.loginwindow autoLoginUser 2>/dev/null)" ]`,
		"[ ! -e /etc/kcpassword ]",
		`[ ! -e "$home/Library/Keychains/login.keychain-db" ]`,
		"! /bin/launchctl print system/com.apple.screensharing",
		`[ ! -e "/etc/sudoers.d/$LOGIN_USER-nopasswd" ]`,
		"[ ! -s /var/root/.ssh/authorized_keys ]",
		`for want in 'passwordauthentication no' 'kbdinteractiveauthentication no' 'permitrootlogin no' 'authorizedkeysfile .ssh/authorized_keys'; do`,
		`/usr/bin/sudo -u "$LOGIN_USER" /usr/bin/sudo -k -n true || { echo "sudo asks $LOGIN_USER a password" >&2; exit 1; }`,
		"PasswordAuthentication no",
		"KbdInteractiveAuthentication no",
		"PermitRootLogin no",
		"rm -f /etc/ssh/ssh_host_*",
		"/usr/bin/ssh-keygen -A",
		"/usr/sbin/sshd -T",
		`-authonly "$LOGIN_USER" "$LOGIN_PASSWORD"`,
	} {
		at := strings.LastIndex(script, step)
		switch {
		case at < 0:
			t.Errorf("%s's first login lacks %q: what the image left open would outlive it", name, step)
		case at > key:
			t.Errorf("%s's first login puts the key in before %q: a failure between leaves the guest open and keyed", name, step)
		}
	}
	if marker < key {
		t.Errorf("%s's first login writes its marker before the key", name)
	}
	strict, cleared := strings.Index(script, "\nset -euo pipefail\n"), strings.Index(script, `/bin/rm -f "$marker"`)
	if lock := strings.Index(script, "/etc/ssh/sshd_config.d/000-station.conf"); strict < 0 || cleared < strict || cleared > lock {
		t.Errorf("%s's first login does not stop at its first failure (%d) and clear its marker (%d) before it locks anything (%d): a run that fails would leave a marker", name, strict, cleared, lock)
	}
	if strings.Contains(script, `>> "$home/.ssh/authorized_keys"`) {
		t.Errorf("%s's first login adds its key to the image's: the account's keys are station's alone", name)
	}
	for _, line := range strings.Split(strings.TrimSpace(script[marker:]), "\n")[1:] {
		if !strings.HasSuffix(strings.TrimSpace(line), ">&3") {
			t.Errorf("%s's first login runs %q after its marker, which is its last step", name, line)
		}
	}
}

// invariant: a linux image makes no user and removes none: the base's own
// account is the image's, refused when the base has none before anything is
// touched, and locked as a fetched macOS guest's is: station's sudo rule
// read before the base's goes, its password made random, its keys replaced
// by the image key alone, sshd's password login closed and checked as sshd
// reads it. Each step is one line of the plumbing; none of the image's
// scripts opens it again.
func TestTheLinuxPlumbingLocksTheBasesOwnAccountAndMakesNoUser(t *testing.T) {
	body, err := fs.ReadFile(catalog.Recipes, "images/linux.sh")
	if err != nil {
		t.Fatal(err)
	}
	script := string(body)
	account := strings.Index(script, `id "$LOGIN_USER" >/dev/null 2>&1 || {`)
	if account < 0 || !strings.Contains(script, "\nset -euo pipefail\n") {
		t.Fatal("linux.sh does not refuse a base without its account, or does not stop at its first failure")
	}
	at := account
	for _, step := range []string{
		"cat > /etc/ssh/sshd_config.d/000-station.conf <<'CONF'\nPasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\nAuthorizedKeysFile .ssh/authorized_keys\n",
		`echo "$LOGIN_USER ALL=(ALL) NOPASSWD:ALL" > "$rule"`,
		`visudo -cf "$rule"`,
		`mv -f "$rule" /etc/sudoers.d/60-station-user`,
		`sed -i "/^$LOGIN_USER /d" /etc/sudoers.d/90-cloud-init-users`,
		`sudo -u "$LOGIN_USER" sudo -k -n true || {`,
		`passwd -l "$LOGIN_USER" >/dev/null`,
		`printf '%s\n' "$IMAGE_KEY" > "$home/.ssh/authorized_keys"`,
		`rm -f "$home/.ssh/authorized_keys2" /root/.ssh/authorized_keys /root/.ssh/authorized_keys2`,
		"sshd=$(sshd -T)",
		`for want in 'passwordauthentication no' 'kbdinteractiveauthentication no' 'permitrootlogin no' 'authorizedkeysfile .ssh/authorized_keys'; do`,
		`printf '%s\n' "$sshd" | grep -qx "$want" || {`,
		`[ "$(passwd -S "$LOGIN_USER" | cut -d' ' -f2)" = L ] || {`,
		"systemctl reload ssh.service",
		"\n: > \"$marker\"\n",
		"\napt-get update\n",
	} {
		next := strings.Index(script, step)
		switch {
		case next < 0:
			t.Errorf("linux.sh lacks %q: the base's account would stay open by it", step)
		case next < at:
			t.Errorf("linux.sh runs %q out of its order: the account is checked, locked, then the image is set up", step)
		default:
			at = next
		}
	}
	if cleared := strings.Index(script, "marker=/var/lib/station/locked\nrm -f \"$marker\"\n"); cleared < 0 || cleared > account {
		t.Error("linux.sh does not clear its marker before it touches anything: a run cut would leave an old lock said")
	}
	for _, said := range []string{"chpasswd", "urandom"} {
		if strings.Contains(script, said) {
			t.Errorf("linux.sh holds %q: the account's password is locked, no secret is made", said)
		}
	}
	cleanup, err := fs.ReadFile(catalog.Recipes, "images/linux-cleanup.sh")
	if err != nil {
		t.Fatal(err)
	}
	sealing := string(cleanup)
	if read := strings.Index(sealing, "[ -e /var/lib/station/locked ] || {"); read < 0 || read > strings.Index(sealing, "truncate -s 0 /etc/machine-id") {
		t.Error("linux-cleanup.sh does not refuse an image without the lock's marker before it seals it")
	}
	for _, file := range []string{"images/linux.sh", "images/linux-bake.sh", "images/linux-cleanup.sh", "images/linux-firstboot.sh"} {
		body, err := fs.ReadFile(catalog.Recipes, file)
		if err != nil {
			t.Fatal(err)
		}
		for line := range strings.Lines(string(body)) {
			code := strings.TrimSpace(line)
			if strings.HasPrefix(code, "#") {
				continue
			}
			for _, opens := range []string{"useradd", "adduser", "userdel", "VM_USER", "PasswordAuthentication yes", "passwd -d", "passwd -u", ">> \"$home/.ssh/authorized_keys\""} {
				if strings.Contains(code, opens) {
					t.Errorf("%s holds %q: an image makes and removes no user, and nothing opens its account again: %s", file, opens, code)
				}
			}
		}
	}
}

func TestALinuxBuildIsRacedByNoDailyAptRunAndTheImageKeepsItsUpdates(t *testing.T) {
	// invariant: before its first apt-get, the plumbing makes every apt run
	// of the image wait for another's lock, stops the upstream's daily apt
	// timers for the build's boot and waits for a run they started; no
	// script of the image disables or masks them, so a VM made from it
	// keeps its security updates.
	body, err := fs.ReadFile(catalog.Recipes, "images/linux.sh")
	if err != nil {
		t.Fatal(err)
	}
	script := string(body)
	first := strings.Index(script, "\napt-get ")
	for _, step := range []string{
		`printf 'DPkg::Lock::Timeout "%s";\n' "$APT_LOCK_WAIT" > /etc/apt/apt.conf.d/60-station-lock-wait`,
		"systemctl stop apt-daily.timer apt-daily-upgrade.timer",
		"--value apt-daily.service apt-daily-upgrade.service",
	} {
		if at := strings.Index(script, step); at < 0 || first < 0 || at > first {
			t.Errorf("linux.sh does not run %q before its first apt-get", step)
		}
	}
	for line := range strings.Lines(script) {
		if code := strings.TrimSpace(line); !strings.HasPrefix(code, "#") && (strings.Contains(code, "kill") || strings.Contains(code, "systemctl stop")) && strings.Contains(code, ".service") {
			t.Errorf("linux.sh stops a run in flight, which may be a daily apt run: a killed unattended upgrade leaves dpkg half configured: %s", code)
		}
	}
	for _, file := range []string{"images/linux.sh", "images/linux-bake.sh", "images/linux-cleanup.sh", "images/linux-firstboot.sh"} {
		body, err := fs.ReadFile(catalog.Recipes, file)
		if err != nil {
			t.Fatal(err)
		}
		for line := range strings.Lines(string(body)) {
			if strings.Contains(line, "apt-daily") && (strings.Contains(line, "disable") || strings.Contains(line, "mask")) {
				t.Errorf("%s turns the daily apt timers off for good: %s", file, strings.TrimSpace(line))
			}
		}
	}
}

func TestADigestPinsAndATagDoesNot(t *testing.T) {
	digest := "sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd"
	for ref, want := range map[string]bool{
		"ghcr.io/cirruslabs/macos-tahoe-base@" + digest:                                                                    true,
		"ghcr.io/cirruslabs/macos-tahoe-base:latest":                                                                       false,
		"ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3":                                                                  false,
		"ghcr.io/cirruslabs/macos-tahoe-base@sha256:" + "65C3133A633FDA8753CF1F71F2D55727792D534A2125B0032466563DCC8E58FD": false,
	} {
		if got := catalog.PinnedByDigest(ref); got != want {
			t.Errorf("PinnedByDigest(%q) = %v, want %v", ref, got, want)
		}
	}
}
