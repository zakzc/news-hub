import type { NewsLanguage } from "./types.js";

export interface Source {
  name: string;
  category: string;
  language: NewsLanguage;
  url: string;
}

// Curated free RSS/Atom feeds. Categories appear in the sidebar in the order they first appear here.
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
  { name: "NPR", category: "Tech", language: "en", url: "https://feeds.npr.org/1019/rss.xml" },

  { name: "BBC Sport", category: "Sport", language: "en", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
  { name: "The Guardian", category: "Sport", language: "en", url: "https://www.theguardian.com/uk/sport/rss" },

  { name: "Agência Brasil", category: "Brasil", language: "pt-BR", url: "https://agenciabrasil.ebc.com.br/rss/ultimasnoticias/feed.xml" },
  { name: "G1", category: "Brasil", language: "pt-BR", url: "https://g1.globo.com/rss/g1/" },
  { name: "Tecnoblog", category: "Tecnologia", language: "pt-BR", url: "https://tecnoblog.net/feed/" },
  { name: "Canaltech", category: "Tecnologia", language: "pt-BR", url: "https://canaltech.com.br/rss/" },
  { name: "ge", category: "Esportes", language: "pt-BR", url: "https://ge.globo.com/rss/ge/" },
];
