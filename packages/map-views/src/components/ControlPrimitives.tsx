import { type HTMLAttributes, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';

const CONTROL_SURFACE_CLASS = 'mv:rounded mv:border mv:border-edge mv:bg-card mv:px-2 mv:py-1 mv:text-xs';

/** Wrapping horizontal row for toolbar controls. */
export function ToolbarRow({ children }: { children: ReactNode }) {
  return (
    <div data-mv-part="toolbar" className="mv:flex mv:flex-wrap mv:items-center mv:gap-x-3 mv:gap-y-2 mv:text-sm">
      {children}
    </div>
  );
}

type ActionSurfaceProps = Omit<HTMLAttributes<HTMLDivElement>, 'onClick' | 'onKeyDown' | 'tabIndex' | 'role'> & {
  role?: 'button' | 'radio';
  onActivate: () => void;
};

/**
 * Clickable, keyboard-accessible `div` used instead of native `<button>` because hosts style
 * native buttons globally (e.g. Obsidian fixes button height and disables wrapping).
 */
export function ActionSurface({ role = 'button', onActivate, className = '', ...rest }: ActionSurfaceProps) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: role is always 'button' or 'radio'; native buttons inherit host button styles.
    <div
      {...rest}
      role={role}
      tabIndex={0}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onActivate();
        }
      }}
      className={`mv:cursor-pointer mv:focus-visible:outline-2 mv:focus-visible:outline-accent ${className}`}
    />
  );
}

type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

/** Labelled native select styled for toolbar controls. */
export function SelectControl({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <>
      <label htmlFor={id} className="mv:text-xs mv:text-muted">
        {label}
      </label>
      <select
        id={id}
        data-mv-part="control"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${CONTROL_SURFACE_CLASS} mv:text-ink`}
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value} disabled={opt.disabled}>
            {opt.label}
          </option>
        ))}
      </select>
    </>
  );
}

type MultiSelectOption = {
  value: string;
  label: string;
};

/** Compact searchable multi-select popover for toolbar controls. */
export function MultiSelectDropdown({
  label,
  options,
  selected,
  onChange,
  emptySummary = 'All',
}: {
  label: string;
  options: readonly MultiSelectOption[];
  selected: readonly string[];
  onChange: (values: string[]) => void;
  /** Text shown on the trigger button when nothing is selected. */
  emptySummary?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const optionByValue = useMemo(() => new Map(options.map((opt) => [opt.value, opt])), [options]);
  // Ignore selected values not present in options.
  const activeSelected = useMemo(() => selected.filter((v) => optionByValue.has(v)), [selected, optionByValue]);
  const selectedSet = useMemo(() => new Set(activeSelected), [activeSelected]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q));
  }, [options, query]);

  const summary =
    activeSelected.length === 0
      ? emptySummary
      : activeSelected.length === 1
        ? (optionByValue.get(activeSelected[0]!)?.label ?? activeSelected[0]!)
        : `${optionByValue.get(activeSelected[0]!)?.label ?? activeSelected[0]!} (+${activeSelected.length - 1})`;

  const toggleValue = (val: string) => {
    const next = selectedSet.has(val) ? activeSelected.filter((v) => v !== val) : [...activeSelected, val];
    onChange(next);
  };

  const toggleOpen = () => {
    setOpen((was) => {
      if (was) setQuery('');
      return !was;
    });
  };

  return (
    <div ref={rootRef} className="mv:relative">
      <ActionSurface
        data-mv-part="control"
        data-open={open ? '' : undefined}
        data-active={activeSelected.length > 0 ? '' : undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onActivate={toggleOpen}
        className={`${CONTROL_SURFACE_CLASS} mv:flex mv:items-center mv:gap-1.5 mv:select-none mv:hover:border-accent ${
          activeSelected.length > 0 ? 'mv:border-accent' : ''
        }`}
      >
        <span className="mv:text-muted">{label}:</span>
        <span className="mv:max-w-40 mv:truncate mv:text-ink">{summary}</span>
        <span aria-hidden="true" className="mv:text-[0.65rem] mv:text-muted">
          ▾
        </span>
      </ActionSurface>

      {open && (
        <div
          data-mv-part="popover"
          className="mv:absolute mv:left-0 mv:z-30 mv:mt-1 mv:w-64 mv:rounded-md mv:border mv:border-edge mv:bg-card mv:p-2 mv:shadow-md"
        >
          <div className="mv:mb-1.5 mv:flex mv:items-center mv:gap-1.5">
            <input
              id={searchId}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${label.toLowerCase()}…`}
              aria-label={`Search ${label}`}
              className="mv:w-full mv:rounded mv:border mv:border-edge mv:bg-surface mv:px-2 mv:py-1 mv:text-xs mv:text-ink mv:focus-visible:outline-2 mv:focus-visible:outline-accent"
            />
            {activeSelected.length > 0 && (
              <ActionSurface
                onActivate={() => onChange([])}
                className="mv:shrink-0 mv:px-1 mv:text-xs mv:text-muted mv:hover:text-accent"
              >
                Clear
              </ActionSurface>
            )}
          </div>

          <fieldset aria-label={label} className="mv:m-0 mv:max-h-56 mv:overflow-y-auto mv:border-0 mv:p-0">
            {filteredOptions.length === 0 ? (
              <div className="mv:px-1 mv:py-2 mv:text-xs mv:text-muted">No matching options</div>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <label
                    key={opt.value}
                    className="mv:flex mv:cursor-pointer mv:items-center mv:gap-2 mv:rounded mv:px-1.5 mv:py-1 mv:text-xs mv:text-ink mv:hover:bg-surface"
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggleValue(opt.value)} />
                    <span className="mv:truncate">{opt.label}</span>
                  </label>
                );
              })
            )}
          </fieldset>
        </div>
      )}
    </div>
  );
}
