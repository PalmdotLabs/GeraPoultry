'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Choose, type Choice } from './operation-fields';
import { WorkspaceOverlay } from './workspace-overlay';

export type ChoiceSetup = {
  label: string;
  form: (onCreated: (choice: Choice) => void) => ReactNode;
};

export function ChoiceWithSetup({
  name,
  label,
  choices,
  selected,
  onSelect,
  setup,
}: {
  name: string;
  label: string;
  choices: Choice[];
  selected?: string;
  onSelect?: (value: string) => void;
  setup?: ChoiceSetup | ChoiceSetup[];
}) {
  if (!setup) {
    return (
      <Choose
        name={name}
        label={label}
        choices={choices}
        selected={selected}
        onSelect={onSelect}
      />
    );
  }
  return (
    <EditableChoice
      name={name}
      label={label}
      choices={choices}
      selected={selected}
      onSelect={onSelect}
      setup={setup}
    />
  );
}

function EditableChoice({
  name,
  label,
  choices,
  selected,
  onSelect,
  setup,
}: {
  name: string;
  label: string;
  choices: Choice[];
  selected?: string;
  onSelect?: (value: string) => void;
  setup: ChoiceSetup | ChoiceSetup[];
}) {
  const group = useRef<HTMLDivElement>(null);
  const [added, setAdded] = useState<Choice[]>([]);
  const [value, setValue] = useState(selected ?? '');

  useEffect(() => {
    const form = group.current?.closest('form');
    const reset = () => setValue(selected ?? '');
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [selected]);

  const options = [
    ...choices,
    ...added.filter((record) => !choices.some(({ id }) => id === record.id)),
  ];

  return (
    <div
      ref={group}
      className="grid min-w-0 content-start justify-items-start gap-2"
    >
      <div className="w-full">
        <Choose
          name={name}
          label={label}
          choices={options}
          selected={value}
          onSelect={(id) => {
            setValue(id);
            onSelect?.(id);
          }}
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {(Array.isArray(setup) ? setup : [setup]).map(
          ({ label: action, form }) => (
            <WorkspaceOverlay key={action} title={action} trigger={action}>
              {form((record) => {
                setAdded((current) => [
                  ...current.filter(({ id }) => id !== record.id),
                  record,
                ]);
                setValue(record.id);
                onSelect?.(record.id);
              })}
            </WorkspaceOverlay>
          ),
        )}
      </div>
    </div>
  );
}
