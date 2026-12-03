import type { RemovedArticle } from '../removed'

interface Props {
  entries: RemovedArticle[]
  onRestore: (id: string) => void
}

export function RemovedList({ entries, onRestore }: Props) {
  if (entries.length === 0) return <p className="notice">Nothing removed today.</p>

  return (
    <ul className="removed-list">
      {entries.map((entry) => (
        <li key={entry.id} className="removed-item">
          <div>
            <a href={entry.link} target="_blank" rel="noopener noreferrer">
              {entry.title}
            </a>
            <p className="removed-source">{entry.source}</p>
          </div>
          <button className="btn" onClick={() => onRestore(entry.id)}>
            Add back
          </button>
        </li>
      ))}
    </ul>
  )
}
