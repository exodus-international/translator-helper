import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { Search } from 'lucide-react';
import { useId } from 'react';

export function DashboardSearch({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <InputGroup>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <InputGroupInput
        type="search"
        id={id}
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <InputGroupAddon>
        <Search aria-hidden />
      </InputGroupAddon>
    </InputGroup>
  );
}
