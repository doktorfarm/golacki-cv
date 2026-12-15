import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { hero, person, talks } from '../data'
import { useScrollProgress } from '../hooks/useScrollProgress'
import { anchorClick, reducedMotion } from '../lib/motion'
import { hasWebGL } from '../lib/webgl'
import heartUrl from '../assets/heart.bin?url'
import ContactOrb from './ContactOrb'
import { ArrowUpRight, Roll } from './motion'

// Colour sets for the scene; each pulse moves to the next one.
const PALETTES = [
  { name: 'Spectral', colors: ['#22d3ee', '#3b82f6', '#8b5cf6', '#e879f9'] },
  { name: 'Cardio', colors: ['#fda4af', '#f43f5e', '#a855f7', '#22d3ee'] },
  { name: 'Aurora', colors: ['#5eead4', '#38bdf8', '#6366f1', '#c084fc'] },
  { name: 'Deep field', colors: ['#a5b4fc', '#60a5fa', '#2563eb', '#7c3aed'] },
]

const noop = { pulse() {}, setPalette() {}, setScroll() {}, dispose() {} }

/**
 * Dark opening screen: "chaos in, rhythm out". Under the headline, tangled neon ribbons stream
 * into a beating glass heart and leave it as ordered lines carrying an ECG trace, over a particle
 * wave (lib/heartScene.js). The contact orb opens a panel to speak or type a message; sending it
 * makes the heart race and shifts the colours.
 */
export default function Hero() {
  const section = useRef(null)
  const frame = useRef(null)
  const canvas = useRef(null)
  const copy = useRef(null)
  const scene = useRef(noop)
  const palette = useRef(0)
  const [state, setState] = useState('') // '', 'webgl-ready drawn', 'no-webgl'
  const [bump, setBump] = useState(false)
  const [bpm, setBpm] = useState(68)

  // The scene loads after first paint and only in the browser (the page is prerendered).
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
          palette: PALETTES[0].colors,
          heartUrl,
          reducedMotion,
          onBeat: (b) => alive && setBpm(b),
          onFirstFrame: () => alive && setState('webgl-ready drawn'),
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
    scene.current.setPalette(PALETTES[palette.current].colors)
    frame.current?.classList.add('pulsing')
    setTimeout(() => frame.current?.classList.remove('pulsing'), 1200)
    setBump(true)
    setTimeout(() => setBump(false), 700)
  }, [])

  // On scroll the copy drifts up and fades while the camera moves in on the heart.
  const apply = useCallback((p) => {
    scene.current.setScroll(Math.max(0, (p - 0.5) * 2))
    if (!copy.current) return
    const t = Math.max(0, (p - 0.5) * 2)
    copy.current.style.transform = `translate3d(0, ${t * -60}px, 0)`
    copy.current.style.opacity = String(1 - t * 1.2)
  }, [])
  useScrollProgress(section, apply, 'pass')

  return (
    <section ref={section} className="hero-s relative" aria-label="Introduction">
      <div ref={frame} className={`frame ${state}`}>
        <div className="grid-bg" aria-hidden="true" />
        <canvas ref={canvas} className="scene" aria-hidden="true" />
        <div className="fallback" aria-hidden="true">
          <svg viewBox="0 0 1200 360" preserveAspectRatio="none">
            <defs>
              <linearGradient id="fg" x1="0" x2="1">
                <stop offset="0" stopColor="#22d3ee" /><stop offset=".45" stopColor="#6d7cff" />
                <stop offset=".75" stopColor="#a855f7" /><stop offset="1" stopColor="#e879f9" />
              </linearGradient>
              <pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1" fill="#8b8bb0" opacity=".35" /></pattern>
            </defs>
            <path d="M0 250 C200 160 340 320 600 230 S 980 150 1200 210 V360 H0Z" fill="url(#dots)" />
            <path className="fw" d="M0 200 C120 120 220 300 330 170 S 480 260 560 200 H640 L652 186 L664 214 L676 120 L690 250 L702 196 L760 200 H1200" stroke="url(#fg)" strokeWidth="3" fill="none" />
            <path className="fw" d="M0 230 C140 300 260 120 380 230 S 500 190 560 210 H640 L652 196 L664 224 L676 140 L690 260 L702 206 L760 210 H1200" stroke="url(#fg)" strokeWidth="2" fill="none" opacity=".55" />
          </svg>
        </div>
        <span className="plus-mark" style={{ '--x': 'calc(50% - 420px)', '--y': '96px' }} aria-hidden="true" />
        <span className="plus-mark" style={{ '--x': 'calc(50% + 420px)', '--y': '96px' }} aria-hidden="true" />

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
                {i % 2 ? (i < hero.lines.length - 1 && <br />) : ' '}
              </Fragment>
            ))}
          </h1>
          <p className="fade sub">{hero.lead}</p>

          <div className="fade cta-row">
            <ContactOrb onPulse={pulse} />
            <a className="btn btn-sm" href="#projects" onClick={anchorClick}>
              <Roll>See projects</Roll>
              <ArrowUpRight style={{ transform: 'rotate(135deg)' }} />
            </a>
          </div>
        </div>

        <div className="labels" aria-hidden="true">
          <span className="tag l1">INPUT // UNSTRUCTURED</span>
          <span className="tag l2">CLINICAL_TRIALS // ICH-GCP</span>
          <span className="tag l3">PHARMACY // MPHARM</span>
          <span className="tag l4 r">OUTPUT // SINUS_RHYTHM</span>
          <span className="tag l5">PAEDIATRIC_CARDIAC_SURGERY</span>
        </div>
        <p className={`tag nodes ${bump ? 'bump' : ''}`} aria-hidden="true">
          HR // <span>{bpm}</span> BPM · PAPERS // 04 · TALKS // {String(talks.length).padStart(2, '0')}
        </p>
      </div>

      <dl className="tele wrap-s">
        {hero.facts.map(([big, small]) => (
          <div key={big} className="tele-card">
            <dt>{big}</dt>
            <dd>{small}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
