package application

import (
	"context"
	"path"

	"spwn.sh/core/engine/engine/contract"
	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/configuration"
)

// value: the folders of the home the program keeps its parts under, by their path in the folder `.local`: the
// command on PATH, the state, and the data, which holds the disks of the machines.
const (
	commands = "bin"
	states   = "state"
	datas    = "share"
)

// invariant: an uninstall runs only while no engine answers, so nothing it takes away is in use. It takes away, in
// this order, the link the installer made to the program, only when that link points into the app, the folder of the
// program's state, the app and the one build before it an upgrade kept; a part already gone is skipped, and a file at the link's name that is not that link
// is kept and said. The folder of the data, which holds the disks of the machines, is never touched, and said where
// it is when it is there. Nothing outside the folder `.local` of the home, the folder of the apps and the items of
// the program's own service in the keychain is reached.
func (e Engine) Uninstall(ctx context.Context, _ contract.NoInput) (contract.Uninstall, error) {
	if e.Process.Answers() {
		return contract.Uninstall{}, contract.StillOpen.Of(e.Socket)
	}
	install, gone := e.Install, contract.Uninstall{Removed: []string{}, Left: []contract.Left{}}
	var local system.Files
	if install.Local != nil {
		opened, err := install.Local()
		switch {
		case err == nil:
			local = opened
		case !is(err, system.NoFolder) && !is(err, system.NoFile):
			return gone, contract.Unremoved.Because(install.Home, err)
		}
	}
	if local != nil {
		if install.Apps != nil {
			link := path.Join(commands, configuration.Program)
			switch err := local.Unlink(ctx, link, path.Join(install.At, install.App, install.Program)); {
			case err == nil:
				gone.Removed = append(gone.Removed, path.Join(install.Home, link))
			case is(err, system.Elsewhere):
				gone.Left = append(gone.Left, contract.Left{Path: path.Join(install.Home, link), Why: "it is no link Spwn made to its app, so it was kept as it is"})
			case !is(err, system.NoFile) && !is(err, system.NoFolder):
				return gone, contract.Unremoved.Because(path.Join(install.Home, link), err)
			}
		}
		state := path.Join(states, configuration.Leaf)
		switch err := local.Discard(ctx, state); {
		case err == nil:
			gone.Removed = append(gone.Removed, path.Join(install.Home, state))
		case !is(err, system.NoFolder):
			return gone, contract.Unremoved.Because(path.Join(install.Home, state), err)
		}
		data := path.Join(datas, configuration.Leaf)
		if _, err := local.List(ctx, data); err == nil {
			gone.Left = append(gone.Left, contract.Left{Path: path.Join(install.Home, data), Why: "the disks of your machines and what they hold; remove it by hand once you no longer want them"})
		}
	}
	if install.Apps != nil {
		for _, app := range []string{install.App, before(install.App)} {
			switch err := install.Apps.Discard(ctx, app); {
			case err == nil:
				gone.Removed = append(gone.Removed, path.Join(install.At, app))
			case !is(err, system.NoFolder):
				return gone, contract.Unremoved.Because(path.Join(install.At, app), err)
			}
		}
	}
	gone.Removed, gone.Left = install.unled(ctx, gone.Removed, gone.Left)
	gone.Removed, gone.Left = install.forget(ctx, gone.Removed, gone.Left)
	return gone, nil
}

// value: where Spwn's block lies in the owner's ssh configuration, as an uninstall names it.
const sshBlock = "~/.ssh/config: the block of spwn ssh"

// invariant: Spwn's block is taken back from the owner's ssh configuration, its bytes alone, when it holds what Spwn
// wrote; one that cannot be taken back is left, said with why, and stops nothing.
func (i Install) unled(ctx context.Context, removed []string, left []contract.Left) ([]string, []contract.Left) {
	if i.Unled == nil {
		return removed, left
	}
	if err := i.Unled(ctx); err != nil {
		return removed, append(left, contract.Left{Path: sshBlock, Why: "your ssh configuration could not be read or written, so Spwn's block is left; take out the lines between its two markers by hand"})
	}
	return removed, left
}

// value: where the items of the program's service lie in this Mac's keychain, as an uninstall names them.
const keychained = "keychain: " + configuration.Keychain

// invariant: the items of the program's service are taken away from the keychain last, once the app is gone, by the
// vault, the one part that reaches the keychain, and said removed when there were any; a keychain that cannot be
// reached or refuses leaves them, says so with why, and stops nothing.
func (i Install) forget(ctx context.Context, removed []string, left []contract.Left) ([]string, []contract.Left) {
	forgotten, err := i.Forget(ctx)
	switch {
	case err != nil:
		return removed, append(left, contract.Left{Path: keychained, Why: "the keychain could not be reached, or did not let them go, so the items Spwn keeps there are left; remove them in Keychain Access"})
	case forgotten > 0:
		return append(removed, keychained), left
	}
	return removed, left
}

// invariant: the plan of an uninstall is the uninstall said in its order, with what it may take away; nothing is read
// to say it.
func (e Engine) UninstallPlan(context.Context, contract.NoInput) (call.Plan, error) {
	install := e.Install
	plan := call.Plan{Steps: []string{
		"refuse while Spwn is open",
		"take away the link of the command on PATH, only when it points into the app",
		"take away the folder of what Spwn keeps for itself: its memory and its log",
		"take away the app, and the one build before it an upgrade kept beside it",
		"take Spwn's block back from your ssh configuration, when it holds what Spwn wrote; say when it is left",
		"take away the items Spwn keeps in this Mac's keychain, under " + configuration.Keychain + "; say when they are left",
		"leave the disks of your machines, and say where they are",
	}, Writes: []string{}}
	if install.Local != nil {
		if install.Apps != nil {
			plan.Writes = append(plan.Writes, path.Join(install.Home, commands, configuration.Program))
		}
		plan.Writes = append(plan.Writes, path.Join(install.Home, states, configuration.Leaf))
	}
	if install.Apps != nil {
		plan.Writes = append(plan.Writes, path.Join(install.At, install.App), path.Join(install.At, before(install.App)))
	}
	if install.Unled != nil && install.Home != "" {
		plan.Writes = append(plan.Writes, path.Join(install.Home, ".ssh/config"))
	}
	plan.Writes = append(plan.Writes, keychained)
	return plan, nil
}
