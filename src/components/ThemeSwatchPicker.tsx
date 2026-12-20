import type {PreviewTheme} from '../App';

const THEME_SWATCHES: ReadonlyArray<{
  id: PreviewTheme;
  label: string;
  swatch: string;
  accent: string;
  border: string;
}> = [
  {id: 'default', label: 'Default', swatch: '#F5F4EE', accent: '#C8F135', border: '#D4D0C5'},
  {id: 'neumorphic', label: 'Neumorphic', swatch: '#E8ECF1', accent: '#1E293B', border: '#C9D2DD'},
  {id: 'glassmorphic', label: 'Glass', swatch: 'linear-gradient(135deg,#EEF2FF,#F0FDF4)', accent: '#4F46E5', border: '#CBD5E1'},
  {id: 'liquidglass', label: 'Liquid', swatch: 'linear-gradient(135deg,#E0F2FE,#E2E8F0)', accent: '#0284C7', border: '#94A3B8'},
  {id: 'spatial', label: 'Spatial', swatch: '#14171D', accent: '#F2D600', border: '#334155'},
  {id: 'minimal', label: 'Minimal', swatch: '#FFFFFF', accent: '#171717', border: '#E5E5E5'},
  {id: 'claymorphic', label: 'Clay', swatch: '#F3F1FA', accent: '#696E84', border: '#D7D2EE'},
  {id: 'brutalist', label: 'Brutal', swatch: '#FFFDF7', accent: '#141414', border: '#141414'},
  {id: 'maximalist', label: 'Maximal', swatch: 'linear-gradient(135deg,#FBE4FF,#FFF3C4)', accent: '#69368F', border: '#69368F'},
];

export function ThemeSwatchPicker({
  activeTheme,
  onSelectTheme,
  compact = false,
}: {
  activeTheme: PreviewTheme;
  onSelectTheme: (theme: PreviewTheme) => void;
  compact?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Theme style"
      className={`grid gap-1.5 ${compact ? 'grid-cols-3' : 'grid-cols-3 sm:grid-cols-5'}`}
    >
      {THEME_SWATCHES.map(item => {
        const active = activeTheme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onSelectTheme(item.id)}
            className={`group flex flex-col items-center gap-1 rounded-xl border p-1.5 transition-all text-center ${
              active
                ? 'border-ink bg-volt/25 ring-1 ring-ink'
                : 'border-line bg-canvas/60 hover:border-ink/40'
            }`}
          >
            <span
              className="relative w-full h-5 rounded-md border overflow-hidden shrink-0"
              style={{background: item.swatch, borderColor: item.border}}
            >
              <span
                className="absolute right-1 bottom-1 w-2 h-2 rounded-full"
                style={{backgroundColor: item.accent}}
              />
            </span>
            <span className="text-[10px] font-semibold text-ink leading-tight truncate w-full">
              {item.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
