import { Fragment, useCallback, useEffect, useRef, useState } from 'react'
import { hero, person } from '../data'
import { useScrollProgress } from '../hooks/useScrollProgress'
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

const TICKS = 180
const noop = { pulse() {}, setPalette() {}, setScroll() {}, dispose() {} }
const fmt = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(3)}`

/**
 * Opening screen in the STN Platform system: copy on the left, and on the right an anatomical
 * plasma heart (lib/heartScene.js) beating inside a technical dial: 180 ticks, a crosshair, live axis readouts and
 * leader-line tags. The status box reports the live rate. Clicking the heart, or "Get in touch",
 * sends a pulse through the scene.
 */
export default function Hero() {
  const section = useRef(null)
  const frame = useRef(null)
  const canvas = useRef(null)
  const copy = useRef(null)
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
          onBeat: () => {
            const el = frame.current
            if (!el) return
            el.classList.add('beat')
            setTimeout(() => el.classList.remove('beat'), 160)
          },
          onFirstFrame: () => alive && setState('webgl-ready drawn'),
          onLayout: (l) => alive && setLay(l),
          onTick: ({ bpm, mv, t }) => {
            const r = read.current
            if (r.bpm) r.bpm.textContent = String(bpm)
            if (r.right) r.right.textContent = fmt(mv * 0.9 + 0.04)
            if (r.left) r.left.textContent = fmt(Math.sin(t * 0.7) * 0.18 + 0.2)
            if (r.top) r.top.textContent = `${bpm}`
            if (r.bottom) r.bottom.textContent = `${Math.round(60000 / bpm)} ms`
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

  // On scroll the copy drifts up and fades; the camera rises a little.
  const apply = useCallback((p) => {
    const t = Math.max(0, (p - 0.5) * 2)
    scene.current.setScroll(t)
    if (!copy.current) return
    copy.current.style.transform = `translate3d(0, ${t * -60}px, 0)`
    copy.current.style.opacity = String(1 - t * 1.2)
  }, [])
  useScrollProgress(section, apply, 'pass')

  const dialR = lay ? Math.min(lay.r * 1.75, lay.w * 0.46) : 0

  return (
    <section ref={section} className="hero-s relative" aria-label="Introduction">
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

        {lay && (
          <svg className="dial" width={lay.w} height={lay.h} aria-hidden="true">
            <line className="cross" x1={lay.x} x2={lay.x} y1={0} y2={lay.h} />
            <line className="cross" x1={0} x2={lay.w} y1={lay.y} y2={lay.y} />
            <g className="ring" style={{ transformOrigin: `${lay.x}px ${lay.y}px` }}>
              <circle className="rim" cx={lay.x} cy={lay.y} r={dialR} />
              {Array.from({ length: TICKS }, (_, i) => {
                const a = (i / TICKS) * Math.PI * 2
                const len = i % 15 === 0 ? 12 : i % 5 === 0 ? 7 : 4
                const c = Math.cos(a)
                const s = Math.sin(a)
                return (
                  <line
                    key={i}
                    className={i % 15 === 0 ? 'tick major' : 'tick'}
                    x1={lay.x + c * dialR}
                    y1={lay.y + s * dialR}
                    x2={lay.x + c * (dialR - len)}
                    y2={lay.y + s * (dialR - len)}
                  />
                )
              })}
            </g>
            {/* leader lines to two points on the heart */}
            <polyline className="lead" points={`${lay.x - dialR * 0.95},${lay.y - dialR * 0.62} ${lay.x - dialR * 0.62},${lay.y - dialR * 0.62} ${lay.x - lay.r * 0.42},${lay.y - lay.r * 0.5}`} />
            <circle className="anchor" cx={lay.x - lay.r * 0.42} cy={lay.y - lay.r * 0.5} r="6" />
            <polyline className="lead" points={`${lay.x + lay.r * 0.05},${lay.y + lay.r * 0.86} ${lay.x + dialR * 0.55},${lay.y + dialR * 0.72} ${lay.x + dialR * 0.95},${lay.y + dialR * 0.72}`} />
            <circle className="dotp" cx={lay.x + lay.r * 0.05} cy={lay.y + lay.r * 0.86} r="3" />
          </svg>
        )}
        {lay && (
          <div className="dial-text" aria-hidden="true">
            <span className="axis" style={{ left: lay.x, top: lay.y - dialR - 26 }}>HR <b ref={(el) => (read.current.top = el)}>64</b></span>
            <span className="axis" style={{ left: lay.x, top: lay.y + dialR + 12 }}>RR <b ref={(el) => (read.current.bottom = el)}>938 ms</b></span>
            <span className="axis side" style={{ left: lay.x - dialR - 14, top: lay.y - 8 }}><b ref={(el) => (read.current.left = el)}>+0.200</b></span>
            <span className="axis side r" style={{ left: lay.x + dialR + 14, top: lay.y - 8 }}><b ref={(el) => (read.current.right = el)}>+0.040</b></span>
            <span className="tagbox" style={{ right: lay.w - (lay.x - dialR * 0.95), top: lay.y - dialR * 0.62 - 22 }}>
              PULSE_FIELD_01<br />CARDIO // SYNTHESIS
            </span>
            <span className="tagbox" style={{ left: lay.x + dialR * 0.95, top: lay.y + dialR * 0.72 - 14 }}>CORE_RHYTHM</span>
          </div>
        )}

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

        <p className="pstatus" aria-hidden="true">
          ACTIVE // ECG 01 // <b ref={(el) => (read.current.bpm = el)}>64</b> BPM
        </p>
        <p className="phint" aria-hidden="true">Move to steer · click the heart to pulse</p>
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
