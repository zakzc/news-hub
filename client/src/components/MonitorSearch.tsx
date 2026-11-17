import { useState, type FormEvent } from 'react'
import { MIN_QUERY_LENGTH, isValidQuery } from '../search'

interface Props {
  initialQuery: string
  onSubmit: (query: string) => void
}

export function MonitorSearch({ initialQuery, onSubmit }: Props) {
  const [query, setQuery] = useState(initialQuery)
  const valid = isValidQuery(query)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (valid) onSubmit(query.trim())
  }

  return (
    <form className="monitor-form" role="search" onSubmit={handleSubmit}>
      <input
        className="monitor-input"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search the news, e.g. Ukraine, Nvidia, Copa…"
        aria-label="Search the news"
        aria-describedby="monitor-hint"
      />
      <button className="btn btn-primary" type="submit" disabled={!valid}>
        Submit
      </button>
      <p id="monitor-hint" className="monitor-hint">
        Enter at least {MIN_QUERY_LENGTH} characters.
      </p>
    </form>
  )
}
