export interface Source {
  name: string;
  category: string;
  url: string;
}

// Curated free RSS/Atom feeds. Categories appear in the sidebar in the order they first appear here.
export const SOURCES: Source[] = [
  { name: "BBC News", category: "World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { name: "The Guardian", category: "World", url: "https://www.theguardian.com/world/rss" },
  { name: "Al Jazeera", category: "World", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { name: "NPR", category: "World", url: "https://feeds.npr.org/1004/rss.xml" },
  { name: "DW", category: "World", url: "https://rss.dw.com/rdf/rss-en-world" },

  { name: "BBC News", category: "Tech", url: "https://feeds.bbci.co.uk/news/technology/rss.xml" },
  { name: "The Guardian", category: "Tech", url: "https://www.theguardian.com/uk/technology/rss" },
  { name: "Ars Technica", category: "Tech", url: "https://feeds.arstechnica.com/arstechnica/index" },
  { name: "The Verge", category: "Tech", url: "https://www.theverge.com/rss/index.xml" },
  { name: "NPR", category: "Tech", url: "https://feeds.npr.org/1019/rss.xml" },

  { name: "BBC Sport", category: "Sport", url: "https://feeds.bbci.co.uk/sport/rss.xml" },
  { name: "The Guardian", category: "Sport", url: "https://www.theguardian.com/uk/sport/rss" },
];
