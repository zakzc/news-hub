import type { SourceGroup } from '../disabledSources'

interface Props {
  groups: SourceGroup[]
  disabled: ReadonlySet<string>
  onToggle: (key: string) => void
}

export function SourceList({ groups, disabled, onToggle }: Props) {
  return (
    <div className="source-list">
      {groups.map(({ category, sources }) => (
        <section key={category} aria-label={category}>
          <h2>{category}</h2>
          <ul>
            {sources.map(({ key, name }) => {
              const on = !disabled.has(key)
              return (
                <li key={key} className={on ? 'source-item' : 'source-item source-off'}>
                  <span>{name}</span>
                  <button
                    className="source-toggle"
                    aria-pressed={on}
                    aria-label={`Use ${name} in ${category}`}
                    title={on ? 'Turn off' : 'Turn on'}
                    onClick={() => onToggle(key)}
                  >
                    {on ? '✓' : '✕'}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
