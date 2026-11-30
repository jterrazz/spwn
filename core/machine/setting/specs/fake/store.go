package fake

import "spwn.sh/core/machine/setting/internal/domain"

// value: a shelf and its values held in memory.
type Store struct {
	declared []domain.Declared
	values   map[string]string
}

func New(declared ...domain.Declared) *Store {
	return &Store{declared: declared, values: map[string]string{}}
}

func (s *Store) Setting(name string) (domain.Declared, bool, error) {
	for _, declared := range s.declared {
		if declared.Name == name {
			return declared, true, nil
		}
	}
	return domain.Declared{}, false, nil
}

func (s *Store) Set(machine, name, value string) error {
	s.values[machine+"/"+name] = value
	return nil
}

func (s *Store) Get(machine, name string) (string, bool, error) {
	value, set := s.values[machine+"/"+name]
	return value, set, nil
}

func (s *Store) Unset(machine, name string) error {
	delete(s.values, machine+"/"+name)
	return nil
}
