export function Dropdown({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = "Select",
}: {
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  ariaLabel: string;
  placeholder?: string;
}) {
  const hasValue = options.some(option => option.value === value);
  return (
    <select
      className="app-dropdown"
      aria-label={ariaLabel}
      value={value}
      onChange={event => onChange(event.target.value)}
    >
      {!hasValue && <option value={value} disabled hidden>{placeholder}</option>}
      {options.map(option => (
        <option key={option.value} value={option.value}>{option.label}</option>
      ))}
    </select>
  );
}
