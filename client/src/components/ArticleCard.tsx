import type { Article } from '../api'
import { timeAgo } from '../news'

interface Props {
  article: Article
  featured?: boolean
  followed: boolean
  onToggleFollow: (article: Article) => void
  onRemove: (article: Article) => void
}

export function ArticleCard({ article, featured = false, followed, onToggleFollow, onRemove }: Props) {
  return (
    <article className={featured ? 'card card-featured' : 'card'} data-testid="article">
      <a className="card-link" href={article.link} target="_blank" rel="noopener noreferrer">
        {article.image && <img className="card-image" src={article.image} alt="" loading="lazy" />}
        <div className="card-body">
          <div className="card-meta">
            <span className="chip">{article.category}</span>
            <span>{article.source}</span>
            {article.publishedAt && <span>· {timeAgo(article.publishedAt)}</span>}
          </div>
          <h2 className="card-title">{article.title}</h2>
          {article.summary && <p className="card-summary">{article.summary}</p>}
        </div>
      </a>
      <button
        className="card-btn remove-btn"
        aria-label="Remove for today"
        title="Remove for today"
        onClick={() => onRemove(article)}
      >
        −
      </button>
      <button
        className="card-btn follow-btn"
        aria-pressed={followed}
        aria-label={followed ? 'Unfollow this topic' : 'Follow this topic'}
        title={followed ? 'Unfollow this topic' : 'Follow this topic'}
        onClick={() => onToggleFollow(article)}
      >
        {followed ? '✓' : '+'}
      </button>
    </article>
  )
}
