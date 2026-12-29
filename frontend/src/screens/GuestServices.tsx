import { Search } from "lucide-react";
import type { ReactNode } from "react";

export function ServiceFilters({ options, selected, onSelect, search, onSearch, placeholder }: {
  options: [string,number][];
  selected: string;
  onSelect: (name: string) => void;
  search: string;
  onSearch: (text: string) => void;
  placeholder: string;
}) {
  return <div className="guest-filters">
    <div role="group" aria-label="Filter records">
      {options.map(([name,count]) => <button type="button" key={name} aria-pressed={name===selected} onClick={()=>onSelect(name)}>
        <span>{name}</span><strong>{count}</strong>
      </button>)}
    </div>
    <label className="guest-search">
      <Search size={17} aria-hidden="true" />
      <input type="search" aria-label={placeholder} placeholder={placeholder} value={search} onChange={e=>onSearch(e.target.value)}/>
    </label>
  </div>
}

export function ServiceEmpty({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return <div className="guest-empty" role="status">
    <span>{icon}</span><h2>{title}</h2><p>{children}</p>
  </div>
}
