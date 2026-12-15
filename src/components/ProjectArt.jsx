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

/** Under construction: a Gantt timeline that keeps drawing itself. */
function GanttArt() {
  const rows = [
    ['Lectures', 0, 46],
    ['Lab reports', 18, 34],
    ['Clinical rotation', 30, 52],
    ['Exam prep', 58, 30],
    ['Thesis', 12, 74],
  ]
  return (
    <div className="art art-gantt">
      <span className="relative flex items-center gap-2"><i className="wip-dot" />Multimodal Student Gantt</span>
      <div className="gantt" aria-hidden="true">
        <div className="weeks">{Array.from({ length: 12 }, (_, i) => <i key={i}>W{i + 1}</i>)}</div>
        {rows.map(([label, start, len], i) => (
          <div className="row" key={label}>
            <b>{label}</b>
            <span><em style={{ left: `${start}%`, width: `${len}%`, animationDelay: `${i * 0.35}s` }} /></span>
          </div>
        ))}
        <div className="now" />
      </div>
      <span className="relative tape">Under construction // building</span>
    </div>
  )
}

const arts = { gen: GenArt, cal: CalArt, gantt: GanttArt }

export default function ProjectArt({ id }) {
  const Art = arts[id]
  return Art ? <Art /> : <div className="art bg-bg-2" />
}
