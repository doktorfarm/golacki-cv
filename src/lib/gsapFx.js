import { reducedMotion } from './motion'

/**
 * GSAP ScrollTrigger effects that are not tied to one component: the chips and bullet points
 * of each project card come in one after another when the card reaches the screen.
 * Loaded lazily, so the first paint does not wait for GSAP.
 */
export function startGsapFx() {
  if (reducedMotion || typeof window === 'undefined') return () => {}
  let alive = true
  let ctx
  Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
    if (!alive) return
    gsap.registerPlugin(ScrollTrigger)
    ctx = gsap.context(() => {
      const items = gsap.utils.toArray('.proj-card .points li, .proj-card .chip')
      gsap.set(items, { autoAlpha: 0, y: 18 })
      ScrollTrigger.batch(items, {
        start: 'top 92%',
        once: true,
        onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power3.out', stagger: 0.05, overwrite: true }),
      })
    })
  })
  return () => {
    alive = false
    ctx?.revert()
  }
}
