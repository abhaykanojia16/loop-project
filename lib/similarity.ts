// A deliberately simple retrieval layer: instead of calling a separate
// embeddings API (which would need another API key and pgvector setup),
// we build a bag-of-words term-frequency vector per feedback item and
// score similarity with cosine similarity. This is a documented, honest
// simplification of the "embeddings + vector search" pattern described
// in the brief — good enough to demonstrate the retrieve-then-answer
// (RAG) pattern under a tight deadline.

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);
}

export function toVector(text: string): Record<string, number> {
  const tokens = tokenize(text);
  const vec: Record<string, number> = {};
  for (const t of tokens) vec[t] = (vec[t] || 0) + 1;
  return vec;
}

export function serializeVector(vec: Record<string, number>): string {
  return JSON.stringify(vec);
}

export function deserializeVector(s: string): Record<string, number> {
  return JSON.parse(s);
}

export function cosineSimilarity(a: Record<string, number>, b: Record<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const k in a) {
    normA += a[k] * a[k];
    if (b[k]) dot += a[k] * b[k];
  }
  for (const k in b) normB += b[k] * b[k];
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
