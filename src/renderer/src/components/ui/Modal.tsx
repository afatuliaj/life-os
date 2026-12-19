import { AnimatePresence, motion } from 'framer-motion'
import type { ReactNode } from 'react'

interface Props {
  open: boolean
  onClose: () => void
  title?: string
  children: ReactNode
  width?: number
  // `bare` skips the default white card + title chrome so the children can define their
  // own container (used for the Clash-of-Clans-styled Options panel).
  bare?: boolean
}

export default function Modal({ open, onClose, title, children, width = 480, bare = false }: Props): JSX.Element {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/25 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={onClose}
        >
          <motion.div
            className={
              bare
                ? 'max-h-[88vh] overflow-visible'
                : 'max-h-[85vh] overflow-auto rounded-2xl border border-sg-line bg-sg-clear p-6 shadow-xl'
            }
            style={{ width }}
            initial={{ scale: 0.96, y: 8, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.96, y: 8, opacity: 0 }}
            transition={{ duration: 0.16 }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            {!bare && title && <h2 className="mb-4 text-[23px] font-medium">{title}</h2>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
