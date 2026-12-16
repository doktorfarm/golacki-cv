import Lenis from 'lenis'

export const reducedMotion =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// One shared requestAnimationFrame loop for every scroll-driven effect
// (Lenis, nav, marquee, parallax, cursor preview) instead of one loop per component.
const subscribers = new Set()
let running = false

function loop(t) {
  subscribers.forEach((fn) => fn(t))
  requestAnimationFrame(loop)
}

export function onFrame(fn) {
  subscribers.add(fn)
  if (!running) {
    running = true
    requestAnimationFrame(loop)
  }
  return () => subscribers.delete(fn)
}

// Smooth scroll
let lenis = null

export function startSmoothScroll() {
  if (reducedMotion || lenis) return () => {}
  lenis = new Lenis({ lerp: 0.09, smoothWheel: true })
  const off = onFrame((t) => lenis.raf(t))
  return () => {
    off()
    lenis.destroy()
    lenis = null
  }
}

export function scrollToId(id) {
  const el = id === '#top' ? document.body : document.querySelector(id)
  if (!el) return
  if (lenis) lenis.scrollTo(id === '#top' ? 0 : el, { offset: -20, duration: 1.6 })
  else el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' })
}

// Click handler for in-page anchor links
export function anchorClick(e) {
  const href = e.currentTarget.getAttribute('href')
  if (!href || !href.startsWith('#') || href.length < 2) return
  e.preventDefault()
  scrollToId(href)
}

// Magnetic buttons: a button under the cursor leans a few pixels towards it and springs back on leave.
export function startMagnetic() {
  if (reducedMotion || typeof window === 'undefined' || !window.matchMedia('(hover: hover)').matches) return () => {}
  let el = null
  const move = (e) => {
    const t = e.target.closest?.('.btn, .launch')
    if (t !== el) {
      if (el) el.style.translate = ''
      el = t
    }
    if (!el) return
    const r = el.getBoundingClientRect()
    const x = e.clientX - (r.left + r.width / 2)
    const y = e.clientY - (r.top + r.height / 2)
    el.style.translate = `${x * 0.22}px ${y * 0.32}px`
  }
  const leave = () => {
    if (el) el.style.translate = ''
    el = null
  }
  document.addEventListener('pointermove', move, { passive: true })
  document.addEventListener('pointerleave', leave)
  return () => {
    document.removeEventListener('pointermove', move)
    document.removeEventListener('pointerleave', leave)
  }
}
