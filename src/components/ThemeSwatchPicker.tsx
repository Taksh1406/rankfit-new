import type {PreviewTheme} from '../App';

const THEME_SWATCHES: ReadonlyArray<{
  id: PreviewTheme;
  label: string;
  swatch: string;
  accent: string;
  border: string;
}> = [
  {id: 'default', label: 'Default', swatch: '#F5F4EE', accent: '#C8F135', border: '#D4D0C5'},
  {id: 'neumorphic', label: 'Neumorphic', swatch: '#E7EAF0', accent: '#1F6F6B', border: '#CBD2DD'},
  {id: 'glassmorphic', label: 'Glass', swatch: 'linear-gradient(135deg,#E0E7FF,#CCFBF1)', accent: '#4F46E5', border: '#C7D2FE'},
  {id: 'liquidglass', label: 'Liquid', swatch: 'linear-gradient(135deg,#BAE6FD,#C4B5FD,#A7F3D0)', accent: '#0284C7', border: '#7DD3FC'},
  {id: 'spatial', label: 'Spatial', swatch: '#14171D', accent: '#F2D600', border: '#334155'},
  {id: 'minimal', label: 'Minimal', swatch: '#FFFFFF', accent: '#D9261C', border: '#D4D4D2'},
  {id: 'claymorphic', label: 'Clay', swatch: 'linear-gradient(135deg,#F3EEFF,#FFE8DC)', accent: '#FF6B4A', border: '#DCD2F5'},
  {id: 'brutalist', label: 'Brutal', swatch: '#F4F1E8', accent: '#D8FF00', border: '#0A0A0A'},
  {id: 'maximalist', label: 'Maximal', swatch: 'linear-gradient(135deg,#2D0B54,#FF2E93,#FFC82C)', accent: '#00E5FF', border: '#1A0A2E'},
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
