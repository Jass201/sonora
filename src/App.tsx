import { lazy, Suspense, type ReactNode } from 'react'
import { createBrowserRouter, Link, Navigate, RouterProvider } from 'react-router'
import { Loader2 } from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { ErrorBoundary } from '@/components/GlobalModals'
import { CallbackPage, LoginPage } from '@/pages/Auth'
import { HomePage } from '@/pages/Home'
import { useAuth } from '@/store/auth'
import { EmptyState } from '@/components/ui/primitives'

// Route-level code splitting
const SearchPage = lazy(() => import('@/pages/Search').then((m) => ({ default: m.SearchPage })))
const LibraryPage = lazy(() => import('@/pages/Collections').then((m) => ({ default: m.LibraryPage })))
const LikedPage = lazy(() => import('@/pages/Collections').then((m) => ({ default: m.LikedPage })))
const RecentPage = lazy(() => import('@/pages/Collections').then((m) => ({ default: m.RecentPage })))
const PlaylistPage = lazy(() => import('@/pages/Details').then((m) => ({ default: m.PlaylistPage })))
const AlbumPage = lazy(() => import('@/pages/Details').then((m) => ({ default: m.AlbumPage })))
const ArtistPage = lazy(() => import('@/pages/Details').then((m) => ({ default: m.ArtistPage })))
const DiscoverPage = lazy(() => import('@/pages/Discover').then((m) => ({ default: m.DiscoverPage })))
const MoodPage = lazy(() => import('@/pages/Discover').then((m) => ({ default: m.MoodPage })))
const StatsPage = lazy(() => import('@/pages/Stats').then((m) => ({ default: m.StatsPage })))
const SmartPlaylistsPage = lazy(() => import('@/pages/SmartPlaylists').then((m) => ({ default: m.SmartPlaylistsPage })))
const ForYouPage = lazy(() => import('@/pages/ForYou').then((m) => ({ default: m.ForYouPage })))
const AskLandingPage = lazy(() => import('@/pages/AskLanding').then((m) => ({ default: m.AskLandingPage })))
const ArcadePage = lazy(() => import('@/pages/Arcade').then((m) => ({ default: m.ArcadePage })))
const SettingsPage = lazy(() => import('@/pages/Settings').then((m) => ({ default: m.SettingsPage })))

const S = (el: ReactNode) => (
  <Suspense fallback={<div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-muted" /></div>}>{el}</Suspense>
)

function LoginRoute() {
  const loggedIn = useAuth((s) => s.loggedIn)
  return loggedIn ? <Navigate to="/" replace /> : <LoginPage />
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginRoute /> },
  { path: '/callback', element: <CallbackPage /> },
  {
    path: '/',
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'search', element: S(<SearchPage />) },
      { path: 'library', element: S(<LibraryPage />) },
      { path: 'liked', element: S(<LikedPage />) },
      { path: 'recent', element: S(<RecentPage />) },
      { path: 'playlist/:id', element: S(<PlaylistPage />) },
      { path: 'album/:id', element: S(<AlbumPage />) },
      { path: 'artist/:id', element: S(<ArtistPage />) },
      { path: 'discover', element: S(<DiscoverPage />) },
      { path: 'discover/:mood', element: S(<MoodPage />) },
      { path: 'stats', element: S(<StatsPage />) },
      { path: 'smart', element: S(<SmartPlaylistsPage />) },
      { path: 'arcade', element: S(<ArcadePage />) },
      { path: 'ask', element: S(<AskLandingPage />) },
      { path: 'for-you', element: S(<ForYouPage />) },
      { path: 'settings', element: S(<SettingsPage />) },
      {
        path: '*',
        element: <EmptyState title="Page not found" description="That page doesn't exist." action={<Link to="/" className="text-sm font-semibold text-accent hover:underline">Go home</Link>} />,
      },
    ],
  },
], { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' })

export default function App() {
  return (
    <ErrorBoundary full>
      <RouterProvider router={router} />
    </ErrorBoundary>
  )
}
