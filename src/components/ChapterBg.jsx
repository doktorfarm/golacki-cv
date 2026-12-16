import { useEffect, useRef } from 'react'
import { reducedMotion } from '../lib/motion'
import { hasWebGL } from '../lib/webgl'

const PALETTE = ['#22d3ee', '#6366f1', '#a855f7', '#e879f9']
const clamp = (x) => Math.min(1, Math.max(0, x))

/**
 * Fixed canvas behind the page after the dive into the heart (lib/chapterScene.js). The point
 * cloud follows the sections: blood cells → DNA (statement) → neurons (About) → horizon (Contact).
 * It wakes only once the hero has been scrolled through, so the heart and this never draw together.
 */
export default function ChapterBg() {
  const canvas = useRef(null)
  useEffect(() => {
    if (!hasWebGL()) return
    let alive = true
    let ch = null
    let raf = 0
    const q = (sel) => document.querySelector(sel)
    // 0 → 1 as the top of `el` moves from `from` to `to` (fractions of the viewport height)
    const enter = (el, from, to) => {
      if (!el) return 0
      const vh = window.innerHeight
      return clamp((from * vh - el.getBoundingClientRect().top) / ((from - to) * vh))
    }
    function tick() {
      raf = 0
      if (!alive || !ch) return
      const vh = window.innerHeight
      const dive = q('.dive')
      // how far through the pinned dive we are (0..1), then past it
      let d = 1
      if (dive) {
        const r = dive.getBoundingClientRect()
        d = clamp(-(r.top - 66) / Math.max(1, r.height - vh + 66))
      }
      const on = d > 0.7
      ch.setActive(on)
      canvas.current.style.opacity = String(clamp((d - 0.8) / 0.12))
      if (on) {
        const s1 = enter(q('.manifest'), 0.6, 0.0)
        const s2 = enter(q('#about'), 0.9, 0.25)
        const s3 = enter(q('#contact'), 1.0, 0.35)
        // the project cards are dense: the helix steps back while they pass
        const proj = q('#projects')
        let dim = 1
        if (proj) {
          const r = proj.getBoundingClientRect()
          const inside = clamp((vh * 0.5 - r.top) / (vh * 0.4)) * clamp((r.bottom - vh * 0.3) / (vh * 0.4))
          dim = 1 - inside * 0.55
        }
        ch.set(s1 + s2 + s3, dim)
      }
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(tick)
    }
    import('../lib/chapterScene').then(({ createChapters }) => {
      if (!alive || !canvas.current) return
      ch = createChapters(canvas.current, { palette: PALETTE, reducedMotion })
      tick()
    })
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      alive = false
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      ch?.dispose()
    }
  }, [])
  return <canvas ref={canvas} className="chapters" aria-hidden="true" />
}
