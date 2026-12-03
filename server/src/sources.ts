import type { Language } from "./types.js";

export interface Source {
  name: string;
  category: string;
  language: Language;
  url: string;
}

// Identifies what a reader can turn off: one outlet within one topic, covering all its feeds there.
export function sourceKey(language: Language, category: string, name: string): string {
  return `${language}/${category}/${name}`;
}

// Curated free RSS/Atom feeds. Categories appear in the sidebar in the order they first appear here.
// Duplicate links keep the first source listed, so put category-specific feeds before general ones.
export const SOURCES: Source[] = [
  { name: "BBC News", category: "World", language: "en", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { name: "The Guardian", category: "World", language: "en", url: "https://www.theguardian.com/world/rss" },
  { name: "Al Jazeera", category: "World", language: "en", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { name: "NPR", category: "World", language: "en", url: "https://feeds.npr.org/1004/rss.xml" },
  { name: "DW", category: "World", language: "en", url: "https://rss.dw.com/rdf/rss-en-world" },

  { name: "BBC News", category: "Tech", language: "en", url: "https://feeds.bbci.co.uk/news/technology/rss.xml" },
  { name: "The Guardian", category: "Tech", language: "en", url: "https://www.theguardian.com/uk/technology/rss" },
  { name: "Ars Technica", category: "Tech", language: "en", url: "https://feeds.arstechnica.com/arstechnica/index" },
  { name: "The Verge", category: "Tech", language: "en", url: "https://www.theverge.com/rss/index.xml" },
  { name: "Wired", category: "Tech", language: "en", url: "https://www.wired.com/feed/rss" },
  { name: "NPR", category: "Tech", language: "en", url: "https://feeds.npr.org/1019/rss.xml" },

  { name: "BBC Sport", category: "Sport", language: "en", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
  { name: "The Guardian", category: "Sport", language: "en", url: "https://www.theguardian.com/uk/sport/rss" },

  { name: "The Guardian", category: "Entertainment", language: "en", url: "https://www.theguardian.com/film/rss" },
  { name: "The Guardian", category: "Entertainment", language: "en", url: "https://www.theguardian.com/tv-and-radio/rss" },
  { name: "Variety", category: "Entertainment", language: "en", url: "https://variety.com/feed/" },
  { name: "Deadline", category: "Entertainment", language: "en", url: "https://deadline.com/feed/" },

  { name: "g1", category: "World", language: "pt", url: "https://g1.globo.com/rss/g1/mundo/" },
  { name: "BBC News Brasil", category: "World", language: "pt", url: "https://feeds.bbci.co.uk/portuguese/rss.xml" },
  { name: "Agência Brasil", category: "World", language: "pt", url: "https://agenciabrasil.ebc.com.br/rss/internacional/feed.xml" },

  { name: "g1", category: "Tech", language: "pt", url: "https://g1.globo.com/rss/g1/tecnologia/" },
  { name: "Tecnoblog", category: "Tech", language: "pt", url: "https://tecnoblog.net/feed/" },
  { name: "Olhar Digital", category: "Tech", language: "pt", url: "https://olhardigital.com.br/feed/" },

  { name: "ge", category: "Sport", language: "pt", url: "https://ge.globo.com/rss/ge/" },
  { name: "Agência Brasil", category: "Sport", language: "pt", url: "https://agenciabrasil.ebc.com.br/rss/esportes/feed.xml" },

  { name: "g1", category: "Entertainment", language: "pt", url: "https://g1.globo.com/rss/g1/pop-arte/" },
  { name: "CinePOP", category: "Entertainment", language: "pt", url: "https://cinepop.com.br/feed/" },
  { name: "Observatório do Cinema", category: "Entertainment", language: "pt", url: "https://observatoriodocinema.com.br/feed/" },
  { name: "Canaltech", category: "Entertainment", language: "pt", url: "https://canaltech.com.br/rss/entretenimento/" },

  { name: "CartaCapital", category: "Brazil", language: "pt", url: "https://www.cartacapital.com.br/feed/" },
  { name: "Agência Brasil", category: "Brazil", language: "pt", url: "https://agenciabrasil.ebc.com.br/rss/politica/feed.xml" },
  { name: "g1", category: "Brazil", language: "pt", url: "https://g1.globo.com/rss/g1/" },
];

// Articles in a category are dropped when their title or link matches any of these patterns.
export const EXCLUDED_TOPICS: Record<string, RegExp[]> = {
  Sport: [/rugby/i, /\bnfl/i, /american[- ]football/i, /futebol[- ]americano/i, /super ?bowl/i],
};
