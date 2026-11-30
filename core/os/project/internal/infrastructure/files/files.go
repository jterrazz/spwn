package files

import (
	"bytes"
	"context"
	"errors"
	"path"

	"go.yaml.in/yaml/v3"

	system "spwn.sh/core/engine/system/contract"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/os/project/contract"
	"spwn.sh/core/os/project/internal/application/gateway"
	"spwn.sh/core/os/project/internal/domain"
)

// value: the most bytes of a file of a project that is read.
const most = 1 << 20

// value: the files of the folder Spwn runs in, through the door below it alone; a project's file is written as YAML.
type Folder struct {
	Files system.Files
}

type declaration struct {
	Name    string           `yaml:"name"`
	Harness string           `yaml:"harness"`
	Agents  map[string]agent `yaml:"agents"`
}

type agent struct {
	Harness string `yaml:"harness"`
}

func (f Folder) Read(ctx context.Context, name string) (gateway.Read, error) {
	read, err := f.Files.Read(ctx, name, most)
	switch {
	case gone(err):
		return gateway.Read{}, nil
	case err != nil:
		return gateway.Read{}, contract.Unreadable.Because(name, err)
	}
	return gateway.Read{Bytes: read.Bytes, Held: domain.Held{There: read.Seen.There, Sum: read.Seen.Sum}}, nil
}

func (f Folder) Declared(ctx context.Context, folder string) (domain.Declared, bool, error) {
	name := path.Join(folder, contract.File)
	read, err := f.Read(ctx, name)
	if err != nil || !read.Held.There {
		return domain.Declared{}, false, err
	}
	decoder := yaml.NewDecoder(bytes.NewReader(read.Bytes))
	decoder.KnownFields(true)
	var declared declaration
	if err := decoder.Decode(&declared); err != nil {
		return domain.Declared{}, true, contract.BadFile.Because(name, err)
	}
	agents := make(map[string]string, len(declared.Agents))
	for named, given := range declared.Agents {
		agents[named] = given.Harness
	}
	return domain.Declared{Name: declared.Name, Harness: declared.Harness, Agents: agents}, true, nil
}

func (f Folder) List(ctx context.Context, folder string) ([]string, bool, error) {
	names, err := f.Files.List(ctx, folder)
	switch {
	case gone(err):
		return nil, false, nil
	case err != nil:
		return nil, true, contract.Unreadable.Because(folder, err)
	}
	return names, true, nil
}

func (f Folder) Make(ctx context.Context, folder string) error {
	return f.Files.Make(ctx, folder)
}

func (f Folder) Write(ctx context.Context, name string, data []byte, held domain.Held) error {
	return f.Files.Write(ctx, name, data, domain.Mode, system.Seen{There: held.There, Sum: held.Sum})
}

func (f Folder) Remove(ctx context.Context, name string, held domain.Held) error {
	return f.Files.Remove(ctx, name, system.Seen{There: held.There, Sum: held.Sum})
}

func gone(err error) bool {
	var refused *failure.Error
	return errors.As(err, &refused) && (refused.Mode.Code == system.NoFile.Code || refused.Mode.Code == system.NoFolder.Code)
}
