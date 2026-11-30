import { House, LayoutGrid, Settings } from 'lucide-react'
import { useContext, useState, type ComponentType } from 'react'
import { Link, useLocation, useNavigationType } from 'react-router'
import { lucideProps } from '../ui/icons'
import type { Module } from '../module'
import { mainTabIndex, reachedBySwipe, StripContext } from './mainTabs'
import { isWithin } from './tabs'

type Tab = { to: string; label: string; icon: ComponentType<{ className?: string }>; current: boolean }

const HomeIcon = (props: { className?: string }) => <House {...lucideProps} {...props} />
const ModulesIcon = (props: { className?: string }) => <LayoutGrid {...lucideProps} {...props} />
const SettingsIcon = (props: { className?: string }) => <Settings {...lucideProps} {...props} />

// The tabs along the bottom of the screen: Home, Modules and Settings, whatever the number of Modules.
// It sits in the theme of the screen on view: translucent surface, a hairline on top, the accent on the
// current tab.
export function TabBar({ modules }: { modules: Module[] }) {
  const { pathname, search, state } = useLocation()
  const onModuleScreen = modules.some((module) => isWithin(pathname, module.path))
  const onModules = isWithin(pathname, '/modules') || onModuleScreen

  // As iOS tabs do, Modules remembers where the Owner was under it: away from it, it returns to the
  // last Module screen open (or the Modules screen); on a Module's screen, it opens the Modules screen.
  // A swipe across the Main Tab Screens isn't going to Modules: landing on the Modules screen on the
  // way to Settings keeps the Module screen it remembers (ADR 0019).
  const [lastUnderModules, setLastUnderModules] = useState('/modules')
  const swiped = reachedBySwipe(state, useNavigationType())
  const here = onModuleScreen ? `${pathname}${search}` : onModules && !swiped ? '/modules' : null
  if (here && here !== lastUnderModules) setLastUnderModules(here)

  // On the Main Tab Screens, the tab of the screen the strip is nearest, mid-swipe too.
  const strip = useContext(StripContext)
  const onMainTab = mainTabIndex(pathname) >= 0
  const nearest = onMainTab ? (strip?.nearest ?? null) : null
  const others: Tab[] = [
    { to: onModules ? '/modules' : lastUnderModules, label: 'Modules', icon: ModulesIcon, current: nearest === null ? onModules : nearest === 1 },
    { to: '/settings', label: 'Settings', icon: SettingsIcon, current: nearest === null ? isWithin(pathname, '/settings') : nearest === 2 },
  ]
  // Home is current on Home and on every screen no other tab claims.
  const tabs: Tab[] = [{ to: '/', label: 'Home', icon: HomeIcon, current: !others.some((tab) => tab.current) }, ...others]

  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t-[0.5px] border-line bg-surface/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 [view-transition-name:tab-bar]"
    >
      {tabs.map(({ to, label, icon: TabIcon, current }) => (
        <Link
          // Keyed by label: the Modules tab's `to` changes as the Owner moves, and a new key would remount
          // the link and lose its focus.
          key={label}
          to={to}
          // Between Main Tab Screens, the strip scrolls across instead (ADR 0019).
          viewTransition={!(onMainTab && mainTabIndex(to) >= 0)}
          // On its own Main Tab Screen, a tab scrolls it to its top rather than open it again.
          onClick={(event) => {
            if (!onMainTab || to !== pathname) return
            event.preventDefault()
            strip?.scrollToTop()
          }}
          aria-current={current ? 'page' : undefined}
          className={`flex min-h-[50px] flex-1 flex-col items-center justify-center gap-0.5 pt-1.5 text-[10px] font-medium no-underline ${current ? 'text-accent' : 'text-sub'}`}
        >
          <TabIcon />
          {label}
        </Link>
      ))}
    </nav>
  )
}
