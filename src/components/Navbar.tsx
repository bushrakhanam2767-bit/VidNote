import { useState } from "react"
import { Button } from "./Button"

interface NavbarProps {
  onNewNote?: () => void
}

const links = [
  { name: "Home", href: "/" },
  { name: "Library", href: "/library" },
]

function Navbar({ onNewNote }: NavbarProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <nav className="sticky top-0 z-50 w-full border-b border-slate-200/60 bg-white/80 backdrop-blur-md">
      <div className="flex items-center justify-between h-16 px-4 md:px-8">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-600 to-violet-500 flex items-center justify-center shadow-md shadow-indigo-200/50">
            <svg
              className="w-5 h-5 text-white"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 10V3L4 14h7v7l9-11h-7z"
              />
            </svg>
          </div>
          <span className="font-bold text-xl tracking-tight text-slate-900">
            VidNotes AI
          </span>
        </div>

        <div className="hidden md:flex items-center gap-1">
          {links.map((link) => (
            <a
              key={link.name}
              href={link.href}
              onClick={() => setIsOpen(false)}
              className="text-sm font-medium transition-colors hover:text-indigo-600 text-slate-600"
            >
              {link.name}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={onNewNote}>
            New Note
          </Button>
          <Button onClick={onNewNote} className="hidden sm:block">
            New Note
          </Button>

          <button
            onClick={() => setIsOpen((prev) => !prev)}
            className="md:hidden p-2 text-slate-600 hover:text-slate-900"
            aria-label="Open menu"
          >
            <svg
              className="w-6 h-6"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h16"
              />
            </svg>
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white">
          <div className="px-4 py-4 space-y-3">
            {links.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => setIsOpen(false)}
                className="block px-3 py-2 rounded-md text-base font-medium hover:bg-slate-100 hover:text-indigo-600 text-slate-600"
              >
                {link.name}
              </a>
            ))}
            <button
              onClick={() => {
                setIsOpen(false)
                onNewNote?.()
              }}
              className="w-full px-3 py-2 rounded-md text-base font-medium text-left hover:bg-slate-100 text-indigo-600"
            >
              New Note
            </button>
          </div>
        </div>
      )}
    </nav>
  )
}

export type { NavbarProps }
export default Navbar
