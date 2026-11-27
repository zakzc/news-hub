import { fetch } from '@tauri-apps/plugin-http'
import { createNewsService, type FeedItem, type FetchSource, type Media } from '../../server/src/aggregate.ts'

const MEDIA_NS = 'http://search.yahoo.com/mrss/'

function textOf(parent: Element, tag: string): string | undefined {
  return parent.getElementsByTagName(tag)[0]?.textContent?.trim() || undefined
}

function attr(el: Element, name: string): string | undefined {
  return el.getAttribute(name) ?? undefined
}

function linkOf(item: Element): string | undefined {
  const links = Array.from(item.getElementsByTagName('link'))
  const atom =
    links.find((l) => l.getAttribute('rel') === 'alternate') ?? links.find((l) => !l.hasAttribute('rel') && l.hasAttribute('href'))
  return attr(atom ?? item, 'href') ?? textOf(item, 'link')
}

function isoDateOf(item: Element): string | undefined {
  for (const tag of ['pubDate', 'dc:date', 'published', 'updated']) {
    const text = textOf(item, tag)
    if (!text) continue
    const date = new Date(text)
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
  }
  return undefined
}

function mediaOf(item: Element, tag: string): Media[] | undefined {
  const found = Array.from(item.getElementsByTagNameNS(MEDIA_NS, tag))
  if (found.length === 0) return undefined
  return found.map((el) => ({ $: { url: attr(el, 'url'), width: attr(el, 'width') } }))
}

function snippetOf(html: string | undefined): string | undefined {
  if (!html) return undefined
  // text/html parsing doesn't run scripts.
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim()
  return text || undefined
}

export function parseFeed(xml: string): FeedItem[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) throw new Error('Invalid feed XML')

  const items = [...Array.from(doc.getElementsByTagName('item')), ...Array.from(doc.getElementsByTagName('entry'))]
  return items.map((item) => {
    const content = textOf(item, 'description') ?? textOf(item, 'content') ?? textOf(item, 'summary')
    const enclosure = item.getElementsByTagName('enclosure')[0]
    return {
      title: textOf(item, 'title'),
      link: linkOf(item),
      isoDate: isoDateOf(item),
      contentSnippet: snippetOf(content),
      content,
      contentEncoded: textOf(item, 'content:encoded'),
      enclosure: enclosure ? { url: attr(enclosure, 'url'), type: attr(enclosure, 'type') } : undefined,
      mediaContent: mediaOf(item, 'content'),
      mediaThumbnail: mediaOf(item, 'thumbnail'),
    }
  })
}

function charsetOf(contentType: string | null, bytes: ArrayBuffer): string {
  const fromHeader = contentType?.match(/charset=["']?([^;"'\s]+)/i)?.[1]
  if (fromHeader) return fromHeader
  const prolog = new TextDecoder('latin1').decode(bytes.slice(0, 200))
  return prolog.match(/<\?xml[^>]*encoding=["']([^"']+)["']/i)?.[1] ?? 'utf-8'
}

function decode(bytes: ArrayBuffer, charset: string): string {
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder('utf-8').decode(bytes)
  }
}

const fetchSource: FetchSource = async (source) => {
  const res = await fetch(source.url, {
    signal: AbortSignal.timeout(10_000),
    headers: { 'User-Agent': 'NewsHub/1.0 (personal news reader)' },
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const bytes = await res.arrayBuffer()
  return parseFeed(decode(bytes, charsetOf(res.headers.get('content-type'), bytes)))
}

export const { getNews } = createNewsService(fetchSource)
