import { ALL } from '../news'

interface Props {
  categories: string[]
  counts: Record<string, number>
  selected: string
  onSelect: (category: string) => void
}

export function Sidebar({ categories, counts, selected, onSelect }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <span className="brand-mark">N</span>
        News Hub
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
    </aside>
  )
}
