import { useMemo } from 'react'

// Project previews: real screenshot where available (media/ → npm run images), abstract stand-in otherwise.

function GenArt() {
  const rows = useMemo(() => {
    const b = 'ACGT'
    let seed = 1521 // fixed seed: same markup on server and client
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: 7 }, (_, r) =>
      Array.from({ length: 60 }, (_, i) => ({ c: b[(rnd() * 4) | 0], hit: r === 3 && i > 18 && i < 24 })),
    )
  }, [])
  return (
    <div className="art art-gen">
      <div className="seq">
        {rows.map((row, r) => (
          <div key={r}>{row.map((x, i) => (x.hit ? <mark key={i}>{x.c}</mark> : x.c))}</div>
        ))}
      </div>
      <span className="relative">GenCode, report</span>
      <span className="relative">Variant c.1521_1523del</span>
    </div>
  )
}

function CalArt() {
  const events = [3, 9, 10, 16, 24, 30]
  return (
    <div className="art art-cal">
      <span>November</span>
      <div className="grid7">
        {Array.from({ length: 35 }, (_, i) => (
          <i key={i} className={i === 17 ? 'a' : events.includes(i) ? 'e' : ''} />
        ))}
      </div>
      <span>6 classes, 1 test</span>
    </div>
  )
}

/** Under construction: a small STN Platform dial with a swirl of particles turning inside it. */
function StnArt() {
  const ticks = useMemo(
    () =>
      Array.from({ length: 120 }, (_, i) => {
        const a = (i / 120) * Math.PI * 2
        const l = i % 10 === 0 ? 7 : 3.5
        return [50 + Math.cos(a) * 40, 50 + Math.sin(a) * 40, 50 + Math.cos(a) * (40 - l), 50 + Math.sin(a) * (40 - l), i % 10 === 0]
      }),
    [],
  )
  const dots = useMemo(() => {
    let seed = 97
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: 90 }, (_, i) => {
      const arm = i % 3
      const r = 4 + rnd() * 30
      const a = arm * 2.09 + r * 0.11 + rnd() * 0.5
      return { x: 50 + Math.cos(a) * r, y: 50 + Math.sin(a) * r * 0.62, s: 0.5 + rnd() * 1.2, c: arm }
    })
  }, [])
  return (
    <div className="art art-stn">
      <span className="relative flex items-center gap-2"><i className="wip-dot" />PLATFORM // STN</span>
      <svg className="stn-dial" viewBox="0 0 100 100" aria-hidden="true">
        <line x1="50" y1="2" x2="50" y2="98" className="x" />
        <line x1="2" y1="50" x2="98" y2="50" className="x" />
        <g className="ring">
          <circle cx="50" cy="50" r="40" className="rim" />
          {ticks.map(([x1, y1, x2, y2, major], i) => (
            <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={major ? 'tk mj' : 'tk'} />
          ))}
        </g>
        <g className="swirl">
          {dots.map((d, i) => (
            <circle key={i} cx={d.x} cy={d.y} r={d.s * 0.55} className={`p p${d.c}`} />
          ))}
        </g>
        <circle cx="50" cy="50" r="2.2" className="core" />
      </svg>
      <span className="relative tagline">ACTIVE // BUILD 01 // UNDER CONSTRUCTION</span>
    </div>
  )
}

const arts = { gen: GenArt, cal: CalArt, stn: StnArt }

export default function ProjectArt({ id }) {
  const Art = arts[id]
  return Art ? <Art /> : <div className="art bg-bg-2" />
}
