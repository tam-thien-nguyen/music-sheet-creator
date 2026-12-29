type TabsProps<Id extends string> = {
  label: string;
  tabs: Record<Id, string>;
  active: Id;
  onSelect: (id: Id) => void;
};

export function Tabs<Id extends string>({ label, tabs, active, onSelect }: TabsProps<Id>) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-md border border-line bg-white p-1">
      {(Object.keys(tabs) as Id[]).map((id) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === active}
          onClick={() => onSelect(id)}
          className="h-9 flex-1 cursor-pointer rounded px-3 font-medium whitespace-nowrap text-muted transition-colors hover:text-ink aria-pressed:bg-tint aria-pressed:text-accent"
        >
          {tabs[id]}
        </button>
      ))}
    </div>
  );
}
