package application

import (
	"context"
	"errors"
	"fmt"
	"path"
	"time"

	"spwn.sh/core/extension"
	"spwn.sh/extensions/storage/contract"
	"spwn.sh/extensions/storage/internal/application/gateway"
	"spwn.sh/extensions/storage/internal/domain"
)

var (
	measure = []string{"df", "-Pk", "/"}
	clean   = append([]string{"sh", "-c", `for folder; do rm -rf -- "$HOME/$folder"; done`, "sh"}, contract.Rebuilt...)
)

// value: the use cases of a machine's disk: the host's images, and how long one folder may take to size.
type Disk struct {
	Images gateway.Images
	Bound  time.Duration
}

func (d Disk) Usage(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Usage, error) {
	disk, err := d.read(ctx, machine)
	if err != nil {
		return contract.Usage{}, err
	}
	kept, err := d.Images.Kept(ctx, extension.ConfigurationOf[contract.Configuration](machine).Images)
	if err != nil {
		return contract.Usage{}, contract.Unreadable.Because("the images", err)
	}
	home, err := d.home(ctx, machine)
	if err != nil {
		return contract.Usage{}, err
	}
	usage := contract.Usage{Machine: machine.Name(), Used: disk.Used, Free: disk.Free, Images: domain.Megabytes(kept), Rebuilt: []contract.Rebuildable{}, Unread: []contract.Unread{}}
	for _, cache := range domain.Caches {
		switch size := d.size(ctx, machine, path.Join(home, cache.Folder)); size {
		case domain.Absent:
		case domain.Unread:
			usage.Unread = append(usage.Unread, contract.Unread{Folder: cache.Folder, Why: contract.CouldNotRead})
		case domain.Slow:
			usage.Unread = append(usage.Unread, contract.Unread{Folder: cache.Folder, Why: contract.TooSlow})
		default:
			usage.Rebuilt = append(usage.Rebuilt, contract.Rebuildable{Plugin: cache.Plugin, Goes: cache.Goes, Size: int(size)})
		}
	}
	return usage, nil
}

// invariant: the home is asked of the machine once, by name, since a command of the machine may start in another
// folder; a machine that names no whole path names no home, and its caches are never read as absent.
func (d Disk) home(ctx context.Context, machine extension.Machine) (string, error) {
	ran, err := machine.Run(ctx, "printenv", "HOME")
	switch {
	case err != nil:
		return "", contract.Unreadable.Because(machine.Name()+": the home", err)
	case ran.Exit != 0:
		return "", contract.Unreadable.Of(fmt.Sprintf("%s: `printenv HOME` answered exit %d", machine.Name(), ran.Exit))
	}
	home, named := domain.Home(ran.Output)
	if !named {
		return "", contract.Unreadable.Of(machine.Name() + ": the machine named no home")
	}
	return home, nil
}

// invariant: a folder is named by its whole path and sized by `du` on its own file system with no link followed, so
// nothing outside the folder is counted as its; a size not answered within the bound is too slow, whatever came back.
func (d Disk) size(ctx context.Context, machine extension.Machine, folder string) domain.Sized {
	bounded, stop := context.WithTimeout(ctx, d.Bound)
	defer stop()
	ran, err := machine.Run(bounded, "du", "-skPx", folder)
	switch {
	case errors.Is(bounded.Err(), context.DeadlineExceeded):
		return domain.Slow
	case err != nil:
		return domain.Unread
	}
	return domain.Size(ran.Exit, ran.Output)
}

func (d Disk) Free(ctx context.Context, machine extension.Machine, _ contract.NoInput) (contract.Freed, error) {
	ran, err := machine.Run(ctx, clean...)
	switch {
	case err != nil:
		return contract.Freed{}, contract.NotFreed.Because(machine.Name(), err)
	case ran.Exit != 0:
		return contract.Freed{}, contract.NotFreed.Of(fmt.Sprintf("%s: exit %d", machine.Name(), ran.Exit))
	}
	disk, err := d.read(ctx, machine)
	if err != nil {
		return contract.Freed{}, err
	}
	return contract.Freed{Machine: machine.Name(), Free: disk.Free}, nil
}

// value: the key `storage` of a Machinefile. The plan is one step, when the machine has less free than the file
// declares; the core runs it.
func (d Disk) Plan(ctx context.Context, machine extension.Machine, wanted contract.Wanted) ([]extension.Step, error) {
	disk, err := d.read(ctx, machine)
	if err != nil {
		return nil, err
	}
	if disk.Free >= wanted.Free {
		return nil, nil
	}
	does := fmt.Sprintf("free the caches of %s: %d MB free, %d wanted", machine.Name(), disk.Free, wanted.Free)
	return []extension.Step{extension.WritesUnknown(does, clean, "the caches it frees are whatever the system holds then")}, nil
}

func (d Disk) NearlyFull(ctx context.Context, machine extension.Machine) ([]extension.Finding, error) {
	disk, err := d.read(ctx, machine)
	switch {
	case err != nil:
		return []extension.Finding{{Says: "the disk of " + machine.Name() + " could not be read", Repair: "check that the machine is running"}}, nil
	case disk.NearlyFull(extension.ConfigurationOf[contract.Configuration](machine).NearlyFull):
		return []extension.Finding{{
			Says:   fmt.Sprintf("%s is nearly full: %d MB free of %d", machine.Name(), disk.Free, disk.Used+disk.Free),
			Repair: "run `storage free " + machine.Name() + "`",
		}}, nil
	}
	return nil, nil
}

func (d Disk) read(ctx context.Context, machine extension.Machine) (domain.Disk, error) {
	ran, err := machine.Run(ctx, measure...)
	switch {
	case err != nil:
		return domain.Disk{}, contract.Unreadable.Because(machine.Name(), err)
	case ran.Exit != 0:
		return domain.Disk{}, contract.Unreadable.Of(fmt.Sprintf("%s: `df` answered exit %d", machine.Name(), ran.Exit))
	}
	disk, err := domain.Read(ran.Output)
	if err != nil {
		return domain.Disk{}, contract.Unreadable.Because(machine.Name(), err)
	}
	return disk, nil
}
