import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { hero, person, talks } from '../data'
import { useScrollProgress } from '../hooks/useScrollProgress'
import { anchorClick, reducedMotion } from '../lib/motion'
import { hasWebGL } from '../lib/webgl'
import { ArrowUpRight, Roll } from './motion'

// Colour sets for the neon wave; each pulse moves to the next one.
const PALETTES = [
  { name: 'Spectral', colors: ['#22d3ee', '#3b82f6', '#8b5cf6', '#e879f9'] },
  { name: 'Cardio', colors: ['#fda4af', '#f43f5e', '#a855f7', '#22d3ee'] },
  { name: 'Aurora', colors: ['#5eead4', '#38bdf8', '#6366f1', '#c084fc'] },
  { name: 'Deep field', colors: ['#a5b4fc', '#60a5fa', '#2563eb', '#7c3aed'] },
]

const noop = { pulse() {}, setPalette() {}, dispose() {} }

/**
 * Dark opening screen in the SYNTH style: a framed grid, a live Three.js wave of particles and
 * neon ribbons under the headline, mono telemetry labels, and a glowing message field.
 * Sending a message sends an energy ring through the wave, shifts its colours, then opens mail.
 */
export default function Hero() {
  const section = useRef(null)
  const frame = useRef(null)
  const canvas = useRef(null)
  const copy = useRef(null)
  const scene = useRef(noop)
  const palette = useRef(0)
  const [state, setState] = useState('') // '', 'webgl-ready drawn', 'no-webgl'
  const [status, setStatus] = useState('')
  const [bump, setBump] = useState(false)

  // The scene loads after first paint and only in the browser (the page is prerendered).
  useEffect(() => {
    let alive = true
    let s = noop
    if (!hasWebGL()) {
      setState('no-webgl')
      return
    }
    import('../lib/synthScene')
      .then(({ createScene }) => {
        if (!alive) return
        s = createScene(canvas.current, {
          palette: PALETTES[0].colors,
          reducedMotion,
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

  const send = (e) => {
    e.preventDefault()
    const text = e.currentTarget.elements.msg.value.trim()
    pulse()
    setStatus(text ? `Opening your mail app → “${text.slice(0, 60)}${text.length > 60 ? '…' : ''}”` : 'Opening your mail app…')
    const body = text ? `?subject=${encodeURIComponent('Hello from your website')}&body=${encodeURIComponent(text)}` : ''
    setTimeout(() => window.location.assign(`mailto:${person.email}${body}`), reducedMotion ? 100 : 900)
    setTimeout(() => setStatus(''), 6000)
  }

  // On scroll the copy drifts up and fades, so the wave takes over the frame.
  const apply = useCallback((p) => {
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
            <path d="M0 230 C200 140 340 300 600 200 S 980 120 1200 190 V360 H0Z" fill="url(#dots)" />
            <path className="fw" d="M0 240 C220 150 380 300 600 210 S 1000 110 1200 180" stroke="url(#fg)" strokeWidth="3" fill="none" />
            <path className="fw" d="M0 270 C260 200 420 250 640 240 S 960 160 1200 230" stroke="url(#fg)" strokeWidth="2" fill="none" opacity=".6" />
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

          <form className="fade prompt" onSubmit={send} autoComplete="off">
            <div className="field">
              <svg className="spark" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <defs><linearGradient id="sg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="#e9d5ff" /><stop offset="1" stopColor="#7c3aed" /></linearGradient></defs>
                <path d="M10 3 L12 9 L18 11 L12 13 L10 19 L8 13 L2 11 L8 9Z" fill="url(#sg)" />
                <path d="M19 2 L19.8 4.2 L22 5 L19.8 5.8 L19 8 L18.2 5.8 L16 5 L18.2 4.2Z" fill="#c4b5fd" />
              </svg>
              <label className="sr-only" htmlFor="msg">Write me a short message</label>
              <input id="msg" name="msg" type="text" placeholder="Working on a study, a ward or a tool? Say hello…" maxLength={300} />
              <button className="cta" type="submit">
                Get in touch <span aria-hidden="true">→</span>
              </button>
            </div>
            <p className="hint">{person.email} • usually replies within a day</p>
            <p className="status" role="status" aria-live="polite">{status}</p>
          </form>
          <a className="fade btn btn-sm mt-5" href="#projects" onClick={anchorClick}>
            <Roll>See projects</Roll>
            <ArrowUpRight style={{ transform: 'rotate(135deg)' }} />
          </a>
        </div>

        <div className="labels" aria-hidden="true">
          <span className="tag l1">PAEDIATRIC_CARDIAC_SURGERY</span>
          <span className="tag l2">CLINICAL_TRIALS // ICH-GCP</span>
          <span className="tag l3">PHARMACY // MPHARM</span>
          <span className="tag l4 r">CLINICAL_GENOMICS // ACMG</span>
          <span className="tag l5">05 // MEDICINE, GDAŃSK</span>
        </div>
        <p className={`tag nodes ${bump ? 'bump' : ''}`}>
          PAPERS // 04 · TALKS // <span>{String(talks.length).padStart(2, '0')}</span>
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
