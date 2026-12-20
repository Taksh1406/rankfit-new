import type {TabKey} from '../types/rankfit';
import bgHome from '../assets/images/spatial_bg_home_1797754730664.jpg';
import bgTrain from '../assets/images/spatial_bg_train_1797754730767.jpg';
import bgFuel from '../assets/images/spatial_bg_fuel_1797754731486.jpg';
import bgActivity from '../assets/images/spatial_bg_activity_1797754732253.jpg';
import bgProgress from '../assets/images/spatial_bg_progress_1797754730501.jpg';
import bgProfile from '../assets/images/spatial_bg_profile_1797754732386.jpg';

const BACKDROPS: ReadonlyArray<{key: TabKey; src: string; tint: string}> = [
  {
    key: 'home',
    src: bgHome,
    tint: 'radial-gradient(ellipse 72% 52% at 78% 18%, rgba(242, 214, 0, 0.14) 0%, transparent 62%), radial-gradient(ellipse 65% 55% at 15% 85%, rgba(255, 148, 66, 0.10) 0%, transparent 60%)',
  },
  {
    key: 'train',
    src: bgTrain,
    tint: 'radial-gradient(ellipse 68% 54% at 24% 22%, rgba(255, 148, 66, 0.13) 0%, transparent 60%), radial-gradient(ellipse 60% 50% at 85% 80%, rgba(242, 214, 0, 0.09) 0%, transparent 58%)',
  },
  {
    key: 'fuel',
    src: bgFuel,
    tint: 'radial-gradient(ellipse 70% 54% at 76% 24%, rgba(255, 148, 66, 0.14) 0%, transparent 60%), radial-gradient(ellipse 64% 52% at 20% 82%, rgba(87, 196, 139, 0.12) 0%, transparent 60%)',
  },
  {
    key: 'activity',
    src: bgActivity,
    tint: 'radial-gradient(ellipse 70% 52% at 62% 20%, rgba(87, 196, 139, 0.12) 0%, transparent 58%), radial-gradient(ellipse 60% 50% at 18% 85%, rgba(242, 214, 0, 0.10) 0%, transparent 58%)',
  },
  {
    key: 'progress',
    src: bgProgress,
    tint: 'radial-gradient(ellipse 72% 52% at 50% 18%, rgba(242, 214, 0, 0.16) 0%, transparent 60%), radial-gradient(ellipse 58% 48% at 84% 84%, rgba(255, 148, 66, 0.08) 0%, transparent 56%)',
  },
  {
    key: 'profile',
    src: bgProfile,
    tint: 'radial-gradient(ellipse 64% 48% at 50% 10%, rgba(242, 214, 0, 0.10) 0%, transparent 58%)',
  },
];

export function SpatialBackdrop({activeTab, profileOpen}: {activeTab: Exclude<TabKey, 'profile'>; profileOpen: boolean}) {
  const sceneKey: TabKey = profileOpen ? 'profile' : activeTab;
  const activeMeta = BACKDROPS.find(b => b.key === sceneKey) ?? BACKDROPS[0];

  return (
    <div
      aria-hidden="true"
      className="rf-spatial-env fixed inset-0 z-0 pointer-events-none overflow-hidden bg-[#0A0C10]"
    >
      {BACKDROPS.map(({key, src}) => {
        const isCurrent = key === sceneKey;
        return (
          <img
            key={key}
            src={src}
            alt=""
            referrerPolicy="no-referrer"
            className={`rf-spatial-env-img absolute inset-0 w-full h-full object-cover object-center transition-all duration-700 ease-out ${
              isCurrent ? 'opacity-55 scale-100' : 'opacity-0 scale-[1.04]'
            }`}
          />
        );
      })}
      {/* Ambient section lighting wash */}
      <div
        className="absolute inset-0 transition-opacity duration-700"
        style={{backgroundImage: activeMeta.tint}}
      />
      {/* Deep charcoal contrast scrim so glass surfaces & typography stay effortlessly legible */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 50% 42%, rgba(10, 12, 16, 0.34) 0%, rgba(8, 10, 14, 0.80) 100%), linear-gradient(180deg, rgba(8, 10, 14, 0.56) 0%, rgba(10, 12, 16, 0.42) 48%, rgba(8, 10, 14, 0.84) 100%)',
        }}
      />
    </div>
  );
}
