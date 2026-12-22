import { LogOut, Sparkles } from 'lucide-react'

type Props = {
  label: string
  name: string
  onSignOut: () => void | Promise<void>
}

export default function WorkspaceHeader({ label, name, onSignOut }: Props) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'TL'

  return (
    <header className="workspace-header">
      <a className="brand-lockup" href="#top" aria-label="ThinkLoop home">
        <span className="brand-mark"><Sparkles size={18} /></span>
        <span>ThinkLoop</span>
      </a>
      <div className="header-middle"><span className="header-dot" />{label}</div>
      <div className="header-account">
        <div className="avatar" aria-hidden="true">{initials}</div>
        <span className="header-name">{name}</span>
        <button className="icon-button" onClick={() => void onSignOut()} aria-label="Sign out" title="Sign out">
          <LogOut size={17} />
        </button>
      </div>
    </header>
  )
}
