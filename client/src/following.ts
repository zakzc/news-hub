import type { Article } from './api'

// Minimum cosine similarity for an article to count as the same topic as a followed one.
export const RELATED_THRESHOLD = 0.2

export const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

const STOPWORDS = new Set(
  normalize(
    // English
    'the and for are but not you all any can had her was one our out has have his how its may new now old see two who did get got him let say she too use with from this that they them then than there their what when where which while will would could should about after again also been before being between both down each into just more most much must only other over same some such very what your into said says year years week time first last says told amid among back make made take still like many people here live latest news update updates video watch '+
    // Portuguese
    'que para com uma por mais como mas foi ser tem são seu sua dos das nos nas pelo pela pelos pelas este esta isso essa esse ele ela eles elas entre sobre após até sem sob também quando onde muito muita já ainda pode podem vai vão ter está estão era diz disse ano anos dia dias hoje ontem agora onde qual quais depois antes contra novo nova veja assista'
  ).split(' '),
)

function tokenize(text: string | null): string[] {
  if (!text) return []
  return normalize(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 3 && !STOPWORDS.has(word) && !/^\d+$/.test(word))
    .map((word) => (word.length > 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word))
}

type Vector = Map<string, number>

function termCounts(article: Article): Vector {
  const counts: Vector = new Map()
  // Headlines carry the subject, so they weigh more than the summary.
  for (const word of tokenize(article.title)) counts.set(word, (counts.get(word) ?? 0) + 2)
  for (const word of tokenize(article.summary)) counts.set(word, (counts.get(word) ?? 0) + 1)
  return counts
}

function cosine(a: Vector, b: Vector): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (const [word, weight] of a) {
    normA += weight * weight
    dot += weight * (b.get(word) ?? 0)
  }
  for (const weight of b.values()) normB += weight * weight
  return normA && normB ? dot / Math.sqrt(normA * normB) : 0
}

/** Followed articles plus every article whose topic is similar to one of them, newest first. */
export function followingArticles(followed: Article[], articles: Article[]): Article[] {
  if (followed.length === 0) return []

  const corpus = [...articles, ...followed.filter((f) => !articles.some((a) => a.id === f.id))]
  const counts = new Map(corpus.map((a) => [a.id, termCounts(a)]))

  // Inverse document frequency: words shared by many articles say little about the topic.
  const documentFrequency = new Map<string, number>()
  for (const vector of counts.values()) {
    for (const word of vector.keys()) documentFrequency.set(word, (documentFrequency.get(word) ?? 0) + 1)
  }
  const weighted = (article: Article): Vector => {
    const vector: Vector = new Map()
    for (const [word, count] of counts.get(article.id) ?? []) {
      vector.set(word, count * Math.log(corpus.length / (documentFrequency.get(word) ?? 1)))
    }
    return vector
  }

  const followedVectors = followed.map(weighted)
  const followedIds = new Set(followed.map((f) => f.id))
  const related = articles.filter(
    (a) => !followedIds.has(a.id) && followedVectors.some((v) => cosine(v, weighted(a)) >= RELATED_THRESHOLD),
  )

  return [...followed, ...related].sort(
    (a, b) => (b.publishedAt ? Date.parse(b.publishedAt) : 0) - (a.publishedAt ? Date.parse(a.publishedAt) : 0),
  )
}
