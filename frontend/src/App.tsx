import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import Landing from './Landing'
import Shell from './Shell'
export default function App() {
  const [started, setStarted] = useState(false)
  return (
    <AnimatePresence mode="wait">
      {started
        ? <motion.div key="app" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: .5 }}><Shell onHome={() => setStarted(false)} /></motion.div>
        : <motion.div key="land" exit={{ opacity: 0 }} transition={{ duration: .35 }}><Landing onStart={() => setStarted(true)} /></motion.div>}
    </AnimatePresence>
  )
}
