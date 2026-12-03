import type { Module } from '../../core/module'
import { MusicHomeCard } from './HomeCard'
import { MicIcon } from './icon'
import { KaraokeScreen } from './KaraokeScreen'
import { LearningScreen } from './LearningScreen'
import { MusicScreen } from './MusicScreen'
import { MusicSettingsSection } from './SettingsSection'
import { SongPage } from './SongPage'

// The Music Module: Songs to learn to sing at karaoke in Japan, which the Music Assistant finds and
// explains, and Nando keeps in two Spotify playlists (feriosch/nando-server ADR 0022). The app is for
// tapping: typing goes to the Music Assistant, in Telegram.
export const music: Module = {
  id: 'music',
  name: 'Music',
  path: '/music',
  // Encore (src/index.css).
  theme: 'theme-music',
  icon: MicIcon,
  routes: [
    { index: true, element: <MusicScreen /> },
    { path: 'learning', element: <LearningScreen /> },
    { path: 'karaoke', element: <KaraokeScreen /> },
    { path: 'songs/:id', element: <SongPage /> },
  ],
  homeCards: [{ id: 'music', Component: MusicHomeCard }],
  settingsSections: [{ id: 'music', title: 'Music', Component: MusicSettingsSection }],
}
