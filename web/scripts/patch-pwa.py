import sys, pathlib

def patch(path, edits):
    p = pathlib.Path(path)
    s = p.read_text()
    for i, (old, new) in enumerate(edits, 1):
        if s.count(old) != 1:
            sys.exit(f"{path}: edit #{i} anchor found {s.count(old)} times, expected 1:\n{old[:90]}")
        s = s.replace(old, new)
    p.write_text(s)
    print("patched", path)

patch("src/app/page.tsx", [
 ('import { timeAgo } from "@/lib/format";',
  'import { clock, timeAgo } from "@/lib/format";\n'
  'import { useFavourites } from "@/lib/favourites";\n'
  'import { ageData, cacheKey, loadCache, saveCache } from "@/lib/offlineCache";\n'
  'import { useOnline } from "@/lib/useOnline";\n'
  'import PwaClient from "@/components/PwaClient";'),
 ('  const [tick, setTick] = useState(0);\n',
  '  const [tick, setTick] = useState(0);\n'
  '  const [view, setView] = useState<"nearby" | "saved">("nearby");\n'
  '  const [staleAt, setStaleAt] = useState<number | null>(null);\n'
  '  const { favs, isFav, toggle } = useFavourites();\n'
  '  const online = useOnline();\n'),
 ('    if (!center) return;\n    let cancelled = false;\n',
  '    if (!center || view !== "nearby") return;\n    let cancelled = false;\n    const key = cacheKey(center, sport, radiusKm);\n'),
 ('      setNotice(null);\n      setPhase("grounds");',
  '      setNotice(null);\n      setStaleAt(null);\n      setPhase("grounds");'),
 ('        setData(r);\n        setSelectedId(r.grounds[0]?.ground.id ?? null);\n      } catch (e) {\n        if (!cancelled) setError(e instanceof Error ? e.message : "Something went wrong");\n      } finally {',
  '        setData(r);\n        setStaleAt(null);\n        saveCache(key, r);\n        setSelectedId(r.grounds[0]?.ground.id ?? null);\n      } catch (e) {\n'
  '        if (cancelled) return;\n'
  '        const hit = loadCache(key);\n'
  '        if (hit) {\n'
  '          const aged = ageData(hit.data);\n'
  '          setData(aged);\n          setStaleAt(hit.savedAt);\n          setSelectedId(aged.grounds[0]?.ground.id ?? null);\n'
  '        } else {\n'
  '          setError(e instanceof Error ? e.message : "Something went wrong");\n'
  '        }\n'
  '      } finally {'),
 ('  }, [center, sport, radiusKm, tick]);\n',
  '  }, [center, sport, radiusKm, tick, view]);\n\n'
  '  // Saved grounds view: rank just the favourites (falls back to the saved snapshot offline)\n'
  '  useEffect(() => {\n'
  '    if (view !== "saved") return;\n'
  '    if (favs.length === 0) {\n      setData(null);\n      setStaleAt(null);\n      return;\n    }\n'
  '    let cancelled = false;\n'
  '    (async () => {\n'
  '      setError(null);\n      setEmpty(false);\n      setNotice(null);\n      setStaleAt(null);\n      setPhase("air");\n'
  '      try {\n'
  '        const r = await fetchRanking(favs.slice(0, MAX_RANKED));\n'
  '        if (cancelled) return;\n'
  '        setData(r);\n        saveCache("saved", r);\n        setSelectedId(r.grounds[0]?.ground.id ?? null);\n'
  '      } catch (e) {\n'
  '        if (cancelled) return;\n'
  '        const hit = loadCache("saved");\n'
  '        if (hit) {\n'
  '          const aged = ageData(hit.data);\n'
  '          setData(aged);\n          setStaleAt(hit.savedAt);\n          setSelectedId(aged.grounds[0]?.ground.id ?? null);\n'
  '        } else {\n'
  '          setError(e instanceof Error ? e.message : "Something went wrong");\n'
  '        }\n'
  '      } finally {\n'
  '        if (!cancelled) setPhase("idle");\n'
  '      }\n'
  '    })();\n'
  '    return () => {\n      cancelled = true;\n    };\n'
  '  }, [view, favs, tick]);\n'),
 ('          <ThemeToggle />\n        </header>',
  '          <div className="flex items-center gap-2">\n            <PwaClient />\n            <ThemeToggle />\n          </div>\n        </header>'),
 ('        {!center && (\n',
  '        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="View">\n'
  '          <button type="button" className="chip" data-on={view === "nearby"} aria-pressed={view === "nearby"} onClick={() => setView("nearby")}>\n'
  '            Nearby grounds\n          </button>\n'
  '          <button type="button" className="chip" data-on={view === "saved"} aria-pressed={view === "saved"} onClick={() => setView("saved")}>\n'
  '            ★ Saved ({favs.length})\n          </button>\n        </div>\n\n'
  '        {!center && view === "nearby" && (\n'),
 ('        {data && !loading && center && (\n',
  '        {view === "saved" && favs.length === 0 && (\n'
  '          <Reveal className="mt-6">\n'
  '            <p className="mx-auto max-w-lg rounded-[1.75rem] border border-dashed border-line p-8 text-center text-soft">\n'
  '              No saved grounds yet. Tap <span className="font-semibold text-ink">Save</span> on any ground to keep it here.\n'
  '            </p>\n          </Reveal>\n        )}\n\n'
  '        {data && !loading && (center || view === "saved") && (\n'),
 ('          <section className="mt-10 space-y-8 sm:mt-14">\n            <Reveal>',
  '          <section className="mt-10 space-y-8 sm:mt-14">\n'
  '            {staleAt && (\n'
  '              <p role="status" className="animate-rise rounded-2xl border border-caution/50 bg-glass-strong px-4 py-3 text-sm text-ink backdrop-blur-xl">\n'
  '                <span className="font-semibold text-caution">{online ? "Couldn\u2019t reach the server." : "You\u2019re offline."}</span>{" "}\n'
  '                Showing saved readings from {timeAgo((Date.now() - staleAt) / 60_000)} ({clock(staleAt)}). The ages below\n'
  '                already include that time. Reconnect and tap Refresh data for current air quality.\n'
  '              </p>\n'
  '            )}\n'
  '            <Reveal>'),
 ('data.dataSource === "mock" ? "text-caution" : "text-go"',
  'data.dataSource === "mock" || staleAt ? "text-caution" : "text-go"'),
 ('{data.dataSource === "mock" ? "Demo data." : "Live station data."}',
  '{staleAt ? "Saved readings." : data.dataSource === "mock" ? "Demo data." : "Live station data."}'),
 ('onClick={onRefresh} disabled={refreshing}', 'onClick={onRefresh} disabled={refreshing || !online}'),
 ('            {data.grounds.length > 0 && (\n              <Reveal delay={80}>',
  '            {center && view === "nearby" && data.grounds.length > 0 && (\n              <Reveal delay={80}>'),
 ('                  onSelect={() => setSelectedId(g.ground.id)}\n                />',
  '                  onSelect={() => setSelectedId(g.ground.id)}\n                  isFav={isFav(g.ground.id)}\n                  onToggleFav={() => toggle(g.ground)}\n                />'),
])

patch("src/components/GroundCard.tsx", [
 ('  selected,\n  onSelect,\n}: {', '  selected,\n  onSelect,\n  isFav,\n  onToggleFav,\n}: {'),
 ('  onSelect: () => void;\n}) {', '  onSelect: () => void;\n  isFav: boolean;\n  onToggleFav: () => void;\n}) {'),
 ('        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">\n',
  '        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm font-semibold">\n'
  '          <button\n            type="button"\n            aria-pressed={isFav}\n'
  '            onClick={(e) => {\n              e.stopPropagation();\n              onToggleFav();\n            }}\n'
  '            className="text-accent"\n          >\n            {isFav ? "★ Saved" : "☆ Save"}\n          </button>\n'),
])
