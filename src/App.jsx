import { useCallback, useEffect } from 'react'
import About from './components/About'
import Backdrop from './components/Backdrop'
import Chrome from './components/Chrome'
import Contact from './components/Contact'
import Faq from './components/Faq'
import Hero from './components/Hero'
import Intro from './components/Intro'
import Manifest from './components/Manifest'
import Marquee from './components/Marquee'
import Nav from './components/Nav'
import Projects from './components/Projects'
import { startGsapFx } from './lib/gsapFx'
import { startMagnetic, startSmoothScroll } from './lib/motion'

export default function App() {
  useEffect(() => {
    window.__app = true // tells public/pre.js the bundle booted
    const stopScroll = startSmoothScroll()
    const stopMagnetic = startMagnetic()
    const stopGsap = startGsapFx()
    return () => {
      stopScroll()
      stopMagnetic()
      stopGsap()
    }
  }, [])

  // The intro curtain lifts → drop `pre` so the headline lines rise behind it.
  const release = useCallback(() => document.documentElement.classList.remove('pre'), [])

  return (
    <>
      <a href="#projects" className="skip">Skip to content</a>
      <Backdrop />
      <Intro onDone={release} />
      <Chrome />
      <Nav />
      <main id="top">
        <Hero />
        <Manifest />
        <Marquee />
        <Projects />
        <About />
        <Faq />
        <Contact />
      </main>
    </>
  )
}
