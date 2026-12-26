import { useEffect, useState } from 'react';
import { useAppState } from './lib/store';
import { Onboarding } from './pages/Onboarding';
import { Home } from './pages/Home';
import { Learn } from './pages/Learn';
import { LessonPlayer } from './pages/LessonPlayer';
import { Practice } from './pages/Practice';
import { PlacementTest } from './pages/PlacementTest';
import { Progress } from './pages/Progress';
import { Settings } from './pages/Settings';
import { ConnectionBadge } from './components/ConnectionBadge';
import { Icon, type IconName } from './components/Icon';

function useRoute(): string[] {
  const read = () => (window.location.hash.replace(/^#\/?/, '') || 'home').split('/');
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

const TABS: { id: string; icon: IconName; label: string }[] = [
  { id: 'home', icon: 'today', label: 'Hari ini' },
  { id: 'learn', icon: 'book', label: 'Belajar' },
  { id: 'practice', icon: 'practice', label: 'Latihan' },
  { id: 'progress', icon: 'trend', label: 'Progres' },
];

export function App() {
  const s = useAppState();
  const [rawPage, param] = useRoute();
  const page = rawPage === 'review' ? 'practice' : rawPage; // old links and bookmarks

  if (!s.profile.onboarded) {
    if (page === 'test') return <PlacementTest />;
    return <Onboarding />;
  }

  // Focus screens: nothing on screen but the task itself.
  if (page === 'lesson') return <LessonPlayer id={param} />;
  if (page === 'test') return <PlacementTest />;
  if (page === 'practice' && param) return <Practice mode={param} />;

  let content;
  switch (page) {
    case 'learn':
      content = <Learn />;
      break;
    case 'practice':
      content = <Practice />;
      break;
    case 'progress':
      content = <Progress />;
      break;
    case 'settings':
      content = <Settings />;
      break;
    default:
      content = <Home />;
  }
  const active = page === 'settings' || TABS.some((t) => t.id === page) ? page : 'home';
  const current = (id: string) => (active === id ? ('page' as const) : undefined);

  return (
    <div className="app">
      <nav className="nav" aria-label="Menu utama">
        <span className="brand">English Me</span>
        <div className="tabs">
          {TABS.map((t) => (
            <a key={t.id} href={`#/${t.id}`} className="tab" aria-current={current(t.id)}>
              <Icon name={t.icon} size={22} />
              <span>{t.label}</span>
            </a>
          ))}
        </div>
        <div className="nav-foot">
          <ConnectionBadge />
          <a href="#/settings" className="tab" aria-current={current('settings')} aria-label="Akun dan pengaturan">
            <Icon name="settings" size={22} />
            <span className="akun-label">Akun</span>
          </a>
        </div>
      </nav>
      <main className="main">{content}</main>
    </div>
  );
}
