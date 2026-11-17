import type { Article } from '../api'
import { timeAgo } from '../news'

interface Props {
  article: Article
  featured?: boolean
}

export function ArticleCard({ article, featured = false }: Props) {
  return (
    <a
      className={featured ? 'card card-featured' : 'card'}
      href={article.link}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="article"
    >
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
  )
}
