import { useId, useMemo } from 'react';
import type { Parameter, ParameterControl } from '../core/definition';
import { MultiSelectDropdown, SelectControl } from './ControlPrimitives';

type InputProps<Kind extends ParameterControl['kind']> = {
  parameter: Parameter & { control: Extract<ParameterControl, { kind: Kind }> };
  value: unknown;
  onChange: (value: unknown) => void;
};

/** A checkbox for a boolean parameter, labelled with the parameter's title. */
export function ToggleParameterInput({ parameter, value, onChange }: InputProps<'toggle'>) {
  const id = useId();
  return (
    <>
      <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
      <label htmlFor={id} className="mv:text-xs mv:text-ink">
        {parameter.title}
      </label>
    </>
  );
}

/** A dropdown for a parameter with one of several options. */
export function SelectParameterInput({ parameter, value, onChange }: InputProps<'select'>) {
  const options = useMemo(
    () => parameter.control.options.map((option) => ({ value: JSON.stringify(option), label: String(option) })),
    [parameter.control.options],
  );
  return (
    <SelectControl
      label={parameter.title}
      value={JSON.stringify(value)}
      options={options}
      onChange={(next) => onChange(JSON.parse(next))}
    />
  );
}

/** A searchable multi-select dropdown for a parameter taking any subset of its options. */
export function MultiSelectParameterInput({ parameter, value, onChange }: InputProps<'multiselect'>) {
  const { options } = parameter.control;
  const serializedOptions = useMemo(
    () => options.map((option) => ({ value: JSON.stringify(option), label: String(option) })),
    [options],
  );
  const selected = useMemo(() => (Array.isArray(value) ? value.map((v) => JSON.stringify(v)) : []), [value]);
  return (
    <MultiSelectDropdown
      label={parameter.title}
      options={serializedOptions}
      selected={selected}
      emptySummary="None"
      onChange={(nextKeys) => {
        const chosen = new Set(nextKeys);
        // Keep the options' order rather than the order of clicks.
        onChange(options.filter((option) => chosen.has(JSON.stringify(option))));
      }}
    />
  );
}

/** The input matching a parameter's control kind. */
export function ParameterInput({
  parameter,
  value,
  onChange,
}: Omit<InputProps<ParameterControl['kind']>, 'parameter'> & { parameter: Parameter }) {
  const { control } = parameter;
  switch (control.kind) {
    case 'toggle':
      return <ToggleParameterInput parameter={{ ...parameter, control }} value={value} onChange={onChange} />;
    case 'select':
      return <SelectParameterInput parameter={{ ...parameter, control }} value={value} onChange={onChange} />;
    case 'multiselect':
      return <MultiSelectParameterInput parameter={{ ...parameter, control }} value={value} onChange={onChange} />;
  }
}
