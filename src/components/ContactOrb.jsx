import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { person } from '../data'
import { reducedMotion } from '../lib/motion'

// What people usually write about. Each one sets the mail subject and a first line.
const INTENTS = [
  { id: 'trial', label: 'A clinical trial', subject: 'Clinical trial', lead: 'I am working on a clinical trial and' },
  { id: 'ward', label: 'A ward or a team', subject: 'Joining a ward or team', lead: 'I lead a ward / clinical team and' },
  { id: 'tool', label: 'A tool or an app', subject: 'A tool for clinicians', lead: 'I have an idea for a tool:' },
  { id: 'paper', label: 'Research or a paper', subject: 'Research collaboration', lead: 'I would like to work together on' },
  { id: 'hi', label: 'Just saying hi', subject: 'Hello', lead: '' },
]

const Recognition = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null

/** Living plasma orb. `level` 0..1 swells it (voice), `mode` changes its speed. */
export function Orb({ size = 220, level = 0, mode = 'idle', className = '' }) {
  return (
    <span
      className={`orb orb-${mode} ${className}`}
      style={{ '--orb': `${size}px`, '--lvl': level.toFixed(3) }}
      aria-hidden="true"
    >
      <i className="orb-halo" />
      <i className="orb-a" />
      <i className="orb-b" />
      <i className="orb-c" />
      <i className="orb-ring" />
      <i className="orb-glint" />
    </span>
  )
}

/**
 * "Talk to me": a small orb button in the hero opens a panel with a big orb.
 * Pick what it is about, then hold the orb and speak (the browser transcribes) or type,
 * and send: the heart in the hero speeds up and a ready e-mail opens.
 */
export default function ContactOrb({ onPulse }) {
  const [open, setOpen] = useState(false)
  const [intent, setIntent] = useState(null)
  const [text, setText] = useState('')
  const [mode, setMode] = useState('idle') // idle | listen | send
  const [level, setLevel] = useState(0)
  const [note, setNote] = useState('')
  const dialog = useRef(null)
  const opener = useRef(null)
  const rec = useRef(null)
  const audio = useRef(null)
  const base = useRef('')
  const want = useRef(false) // still wants to listen (the mic prompt can outlast a press)
  const downAt = useRef(0)

  const close = useCallback(() => {
    stopListening()
    setOpen(false)
    setMode('idle')
    setNote('')
    opener.current?.focus()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && close()
    document.addEventListener('keydown', onKey)
    document.documentElement.classList.add('modal-open')
    dialog.current?.querySelector('button, textarea')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.documentElement.classList.remove('modal-open')
    }
  }, [open, close])

  function pick(i) {
    setIntent(i)
    if (i.lead && !text.trim()) setText(`${i.lead} `)
  }

  // Microphone level drives the orb; speech recognition fills the message.
  async function startListening() {
    if (want.current) return
    want.current = true
    setNote('')
    setMode('listen')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      const an = ctx.createAnalyser()
      an.fftSize = 512
      ctx.createMediaStreamSource(stream).connect(an)
      const buf = new Uint8Array(an.fftSize)
      let raf = 0
      const tick = () => {
        an.getByteTimeDomainData(buf)
        let sum = 0
        for (const v of buf) sum += ((v - 128) / 128) ** 2
        setLevel(Math.min(1, Math.sqrt(sum / buf.length) * 5))
        raf = requestAnimationFrame(tick)
      }
      tick()
      if (!want.current) {
        cancelAnimationFrame(raf)
        stream.getTracks().forEach((t) => t.stop())
        ctx.close()
        return
      }
      audio.current = { stop: () => (cancelAnimationFrame(raf), stream.getTracks().forEach((t) => t.stop()), ctx.close()) }
    } catch {
      want.current = false
      setNote('No microphone access. You can type instead.')
      setMode('idle')
      return
    }
    if (!Recognition) {
      setNote('This browser does not transcribe speech. Type your message below.')
      return
    }
    const r = new Recognition()
    r.lang = navigator.language?.startsWith('pl') ? 'pl-PL' : 'en-GB'
    r.interimResults = true
    r.continuous = true
    base.current = text.trim() ? `${text.trim()} ` : ''
    r.onresult = (e) => {
      let out = ''
      for (let i = 0; i < e.results.length; i++) out += e.results[i][0].transcript
      setText(base.current + out)
    }
    r.onerror = (e) => e.error !== 'aborted' && setNote('Could not hear that. Try again or type.')
    r.onend = () => stopListening()
    rec.current = r
    try {
      r.start()
    } catch {
      /* already started */
    }
  }

  function stopListening() {
    want.current = false
    rec.current?.stop?.()
    rec.current = null
    audio.current?.stop()
    audio.current = null
    setLevel(0)
    setMode((m) => (m === 'listen' ? 'idle' : m))
  }

  function send() {
    const i = intent ?? INTENTS.at(-1)
    setMode('send')
    onPulse?.()
    const q = `?subject=${encodeURIComponent(`${i.subject}: from your website`)}&body=${encodeURIComponent(text.trim())}`
    setNote('Opening your mail app…')
    setTimeout(() => window.location.assign(`mailto:${person.email}${q}`), reducedMotion ? 100 : 1100)
    setTimeout(() => setMode('idle'), 2400)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(person.email)
      setNote('E-mail address copied.')
    } catch {
      setNote(person.email)
    }
  }

  return (
    <>
      <button ref={opener} type="button" className="orb-cta" onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Orb size={46} />
        <span className="orb-cta-text">
          <b>Talk to me</b>
          <small>speak or type · answers within a day</small>
        </span>
      </button>

      {open && createPortal(
        <div className="orb-modal" role="presentation" onClick={(e) => e.target === e.currentTarget && close()}>
          <div ref={dialog} className="orb-panel" role="dialog" aria-modal="true" aria-labelledby="orb-title">
            <button type="button" className="orb-x" onClick={close} aria-label="Close">×</button>
            <p className="orb-kicker"><i className="dot" /> DIRECT LINE // {person.name.toUpperCase()}</p>

            <button
              type="button"
              className="orb-stage"
              onPointerDown={() => {
                downAt.current = Date.now()
                if (want.current) stopListening()
                else startListening()
              }}
              onPointerUp={() => Date.now() - downAt.current > 450 && stopListening()}
              onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.preventDefault(), want.current ? stopListening() : startListening())}
              aria-label={mode === 'listen' ? 'Listening. Tap to stop' : 'Tap or hold to speak'}
            >
              <Orb size={200} level={level} mode={mode} />
              <span className="orb-state">{mode === 'listen' ? 'Listening… tap to stop' : mode === 'send' ? 'Sending' : 'Tap or hold to speak'}</span>
            </button>

            <h2 id="orb-title" className="orb-title">What would you like to talk about?</h2>
            <div className="orb-chips" role="group" aria-label="Topic">
              {INTENTS.map((i) => (
                <button key={i.id} type="button" className={`orb-chip ${intent?.id === i.id ? 'on' : ''}`} aria-pressed={intent?.id === i.id} onClick={() => pick(i)}>
                  {i.label}
                </button>
              ))}
            </div>

            <label className="sr-only" htmlFor="orb-msg">Your message</label>
            <textarea
              id="orb-msg"
              className="orb-text"
              rows={3}
              maxLength={1200}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Tap the orb and speak, or type a few sentences here."
            />
            <div className="orb-actions">
              <button type="button" className="cta" onClick={send} disabled={mode === 'send'}>
                Send as e-mail <span aria-hidden="true">→</span>
              </button>
              <button type="button" className="btn btn-sm" onClick={copy}>Copy address</button>
            </div>
            <p className="orb-note" role="status" aria-live="polite">
              {note || 'Nothing is stored or sent until your mail app opens. Dictation uses your browser’s speech service.'}
            </p>
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
