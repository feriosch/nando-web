import { useContext, useEffect, useState } from 'react'
import { OnViewContext } from '../ui/onView'

type Loadable = {
  isFetchedAfterMount: boolean
  isSuccess: boolean
  refetch: () => Promise<{ isSuccess: boolean }>
}

// Whether `query` has loaded successfully since its screen came on view (`fresh`), so a form that
// sends everything back starts from what the server has now rather than a cached copy, which could
// undo a change made elsewhere. Once fresh, it stays fresh for that visit, so a failed refetch later
// doesn't take away a form being filled in.
//
// A screen opened on its own comes on view as it mounts. Settings is also drawn beside Home and
// Modules in the strip (ADR 0019), long before the Owner may swipe to it: there, each time a swipe
// or a tap lands on it, it loads again. Meanwhile a form shows locked (`Locked`), keeping its place
// so Settings keeps where it was scrolled, and starts afresh from each fresh load: `formKey` is its
// `key`.
export function useLoadedSinceOnView(query: Loadable): { fresh: boolean; formKey: number } {
  const onView = useContext(OnViewContext)
  const [visit, setVisit] = useState(0)
  const [wasOnView, setWasOnView] = useState(onView)
  if (onView !== wasOnView) {
    setWasOnView(onView)
    if (onView) setVisit(visit + 1)
  }

  // Landed on: the load made on landing, and how it went.
  const { refetch } = query
  const [landing, setLanding] = useState<{ visit: number; ok: boolean } | null>(null)
  useEffect(() => {
    if (visit === 0) return
    let current = true
    void refetch().then((result) => {
      if (current) setLanding({ visit, ok: result.isSuccess })
    })
    return () => {
      current = false
    }
  }, [visit, refetch])

  // Loaded: opened on view, once fetched since mounting; landed on, once the landing's load
  // succeeded, or, after it failed, a retry has (the query is only a success again after one).
  const loadedNow =
    visit === 0
      ? query.isFetchedAfterMount && query.isSuccess
      : landing?.visit === visit && (landing.ok || query.isSuccess)
  const [loadedOn, setLoadedOn] = useState<number | null>(loadedNow ? visit : null)
  if (loadedNow && loadedOn !== visit) setLoadedOn(visit)
  return { fresh: onView && (loadedOn === visit || loadedNow), formKey: loadedNow ? visit : (loadedOn ?? -1) }
}
