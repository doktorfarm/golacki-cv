import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { hero, person } from '../data'
import { anchorClick, reducedMotion, scrollToId } from '../lib/motion'
import { hasWebGL } from '../lib/webgl'
import heartUrl from '../assets/heart.bin?url'
import { ArrowUpRight, Roll } from './motion'

// Colour sets for the heart and the wave; each pulse moves to the next one.
const PALETTES = [
  ['#22d3ee', '#3b82f6', '#8b5cf6', '#e879f9'],
  ['#67e8f9', '#6366f1', '#a855f7', '#f472b6'],
  ['#5eead4', '#38bdf8', '#7c3aed', '#c084fc'],
]

const noop = { pulse() {}, setPalette() {}, setScroll() {}, dispose() {} }
/**
 * Opening screen in the STN Platform system: copy on the left, and on the right an anatomical
 * plasma heart (lib/heartScene.js) beating over the ECG lines and the particle wave. The status box
 * reports the live rate. Clicking the heart, or "Get in touch",
 * sends a pulse through the scene.
 */
export default function Hero() {
  const section = useRef(null)
  const frame = useRef(null)
  const canvas = useRef(null)
  const copy = useRef(null)
  const dive = useRef(null)
  const veil = useRef(null)
  const chrome = useRef(null)
  const scene = useRef(noop)
  const palette = useRef(0)
  const read = useRef({})
  const [state, setState] = useState('')
  const [lay, setLay] = useState(null) // { x, y, r, w, h } of the heart on screen

  useEffect(() => {
    let alive = true
    let s = noop
    if (!hasWebGL()) {
      setState('no-webgl')
      return
    }
    import('../lib/heartScene')
      .then(({ createScene }) => {
        if (!alive) return
        s = createScene(canvas.current, {
          palette: PALETTES[0],
          heartUrl,
          reducedMotion,
          onFirstFrame: () => alive && setState('webgl-ready drawn'),
          onLayout: (l) => alive && setLay(l),
          onTick: ({ bpm }) => {
            const r = read.current
            if (r.bpm) r.bpm.textContent = String(bpm)
          },
        })
        scene.current = s
        canvas.current.addEventListener('webglcontextlost', (e) => {
          e.preventDefault()
          setState('no-webgl')
        })
      })
      .catch((err) => {
        console.warn('Hero: 3D scene unavailable, using static fallback.', err)
        if (alive) setState('no-webgl')
      })
    return () => {
      alive = false
      s.dispose()
      scene.current = noop
    }
  }, [])

  const pulse = useCallback(() => {
    palette.current = (palette.current + 1) % PALETTES.length
    scene.current.pulse()
    scene.current.setPalette(PALETTES[palette.current])
    frame.current?.classList.add('pulsing')
    setTimeout(() => frame.current?.classList.remove('pulsing'), 1200)
  }, [])

  // A click near the heart (not on a link or button) pulses it.
  const onFrameClick = (e) => {
    if (!lay || e.target.closest('a, button')) return
    const r = frame.current.getBoundingClientRect()
    if (Math.hypot(e.clientX - r.left - lay.x, e.clientY - r.top - lay.y) < lay.r * 1.6) pulse()
  }

  const getInTouch = (e) => {
    e.preventDefault()
    pulse()
    setTimeout(() => scrollToId('#contact'), reducedMotion ? 0 : 500)
  }

  // The frame stays pinned while you scroll: the copy fades, the camera dives into the heart,
  // and a veil closes over it so the next section ("Where I am heading") follows straight on.
  const apply = useCallback((p) => {
    scene.current?.setScroll(Math.min(1, p / 0.82)) // inside the heart by 82%
    const out = Math.min(1, p / 0.25)
    if (copy.current) {
      copy.current.style.transform = `translate3d(0, ${out * -70}px, 0) scale(${1 - out * 0.06})`
      copy.current.style.opacity = String(1 - out)
    }
    if (chrome.current) chrome.current.style.opacity = String(1 - out)
    // the veil closes over the heart (62–80%), the heart stops and is hidden (from 84%), then the
    // veil opens again onto the page's own canvas (ChapterBg), which carries on with the blood flow
    if (veil.current) {
      const up = Math.min(1, Math.max(0, (p - 0.62) / 0.18))
      const down = Math.min(1, Math.max(0, (p - 0.86) / 0.1))
      const v = up * (1 - down)
      veil.current.style.opacity = String(v * v * (3 - 2 * v))
    }
    const gone = p >= 0.84
    frame.current?.classList.toggle('gone', gone)
    scene.current?.setCovered?.(gone)
  }, [])
  // GSAP ScrollTrigger drives the dive; `scrub` lets the camera catch up with the scroll smoothly
  useEffect(() => {
    if (reducedMotion) return
    let alive = true
    let ctx
    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (!alive || !dive.current) return
      gsap.registerPlugin(ScrollTrigger)
      ctx = gsap.context(() => {
        const st = { p: 0 }
        gsap.to(st, {
          p: 1,
          ease: 'none',
          onUpdate: () => apply(st.p),
          scrollTrigger: { trigger: dive.current, start: 'top top+=66', end: 'bottom bottom', scrub: 0.9 },
        })
      })
    })
    return () => {
      alive = false
      ctx?.revert()
    }
  }, [apply])

  return (
    <section ref={section} className="hero-s relative" aria-label="Introduction">
      <div ref={dive} className="dive">
      <div ref={frame} className={`frame ${state}`} onClick={onFrameClick}>
        <div className="grid-bg" aria-hidden="true" />
        <canvas ref={canvas} className="scene" aria-hidden="true" />
        <div className="fallback" aria-hidden="true">
          <svg viewBox="0 0 1200 360" preserveAspectRatio="none">
            <defs>
              <linearGradient id="fg" x1="0" x2="1">
                <stop offset="0" stopColor="#22d3ee" /><stop offset=".45" stopColor="#6d7cff" />
                <stop offset=".75" stopColor="#a855f7" /><stop offset="1" stopColor="#e879f9" />
              </linearGradient>
            </defs>
            <path className="fw" d="M0 200 H560 L572 186 L584 214 L596 120 L610 250 L622 196 L680 200 H1200" stroke="url(#fg)" strokeWidth="3" fill="none" />
          </svg>
        </div>

        <div ref={copy} className="copy will-change-transform">
          <p className="fade kicker">
            <i className="dot" aria-hidden="true" />
            <span>{person.name},</span>
            <span className="rotor" aria-label={hero.roles.join(', ')}>
              <span aria-hidden="true">
                {[...hero.roles, hero.roles[0]].map((r, i) => (
                  <b key={i}>{r}</b>
                ))}
              </span>
            </span>
          </p>
          <h1 className="hero-title">
            {hero.lines.map((l, i) => (
              <Fragment key={i}>
                <span className={`line ${i % 2 ? 'neon' : ''}`}>
                  <span>{l}</span>
                </span>
                {i % 2 ? i < hero.lines.length - 1 && <br /> : ' '}
              </Fragment>
            ))}
          </h1>
          <p className="fade sub">{hero.lead}</p>
          <div className="fade cta-row">
            <a className="launch" href="#contact" onClick={getInTouch}>Get in touch</a>
            <a className="btn btn-sm" href="#projects" onClick={anchorClick}>
              <Roll>See projects</Roll>
              <ArrowUpRight style={{ transform: 'rotate(135deg)' }} />
            </a>
          </div>
        </div>

        <div ref={chrome} className="hud">
          <p className="pstatus" aria-hidden="true">
            ACTIVE // ECG 01 // <b ref={(el) => (read.current.bpm = el)}>64</b> BPM
          </p>
          <p className="phint" aria-hidden="true">Move to steer · click the heart to pulse · scroll to dive in</p>
        </div>
        <div ref={veil} className="veil" aria-hidden="true" />
      </div>
      </div>
    </section>
  )
}
