import { ALL, FOLLOWING, MONITOR, REMOVED, SOURCES_VIEW } from '../news'
import newsIcon from '../assets/newsIcon.png'

interface Props {
  categories: string[]
  counts: Record<string, number>
  followingCount: number
  monitorCount: number | null
  removedCount: number
  selected: string
  onSelect: (category: string) => void
}

export function Sidebar({ categories, counts, followingCount, monitorCount, removedCount, selected, onSelect }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <img className="brand-icon" src={newsIcon} alt="" />
        Zak's News Hub
      </div>
      <nav aria-label="Categories">
        <p className="nav-label">Categories</p>
        {[ALL, ...categories].map((category) => (
          <button
            key={category}
            className="nav-item"
            aria-current={category === selected ? 'page' : undefined}
            onClick={() => onSelect(category)}
          >
            <span>{category}</span>
            <span className="nav-count">{counts[category] ?? 0}</span>
          </button>
        ))}
      </nav>
      <nav aria-label="Following" className="nav-section">
        <p className="nav-label">Your topics</p>
        <button
          className="nav-item"
          aria-current={selected === FOLLOWING ? 'page' : undefined}
          onClick={() => onSelect(FOLLOWING)}
        >
          <span>{FOLLOWING}</span>
          <span className="nav-count">{followingCount}</span>
        </button>
        <button
          className="nav-item"
          aria-current={selected === MONITOR ? 'page' : undefined}
          onClick={() => onSelect(MONITOR)}
        >
          <span>{MONITOR}</span>
          {monitorCount !== null && <span className="nav-count">{monitorCount}</span>}
        </button>
        <button
          className="nav-item"
          aria-current={selected === REMOVED ? 'page' : undefined}
          onClick={() => onSelect(REMOVED)}
        >
          <span>{REMOVED}</span>
          <span className="nav-count">{removedCount}</span>
        </button>
        <button
          className="nav-item"
          aria-current={selected === SOURCES_VIEW ? 'page' : undefined}
          onClick={() => onSelect(SOURCES_VIEW)}
        >
          <span>{SOURCES_VIEW}</span>
        </button>
      </nav>
    </aside>
  )
}
