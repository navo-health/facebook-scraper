export function randomDelay(minMs: number, maxMs: number): Promise<void> {
  const delay = minMs + Math.random() * (maxMs - minMs);
  return new Promise(resolve => setTimeout(resolve, delay));
}

export function parsePostId(url: string): string | null {
  // Match /permalink/123456/ or /posts/123456/
  const match = url.match(/\/(?:permalink|posts)\/(\d+)/);
  if (match) return match[1]!;

  // Match pfbid-style IDs: /posts/pfbid02ABC...
  const pfbMatch = url.match(/\/(?:permalink|posts)\/(pfbid[a-zA-Z0-9]+)/);
  if (pfbMatch) return pfbMatch[1]!;

  return null;
}

export function parseRelativeTimestamp(text: string): string | null {
  const now = new Date();

  if (/just now/i.test(text)) return now.toISOString();

  const minMatch = text.match(/(\d+)\s*m(?:in)?/i);
  if (minMatch) {
    now.setMinutes(now.getMinutes() - parseInt(minMatch[1]!, 10));
    return now.toISOString();
  }

  const hrMatch = text.match(/(\d+)\s*h(?:r|our)?/i);
  if (hrMatch) {
    now.setHours(now.getHours() - parseInt(hrMatch[1]!, 10));
    return now.toISOString();
  }

  const dayMatch = text.match(/(\d+)\s*d(?:ay)?/i);
  if (dayMatch) {
    now.setDate(now.getDate() - parseInt(dayMatch[1]!, 10));
    return now.toISOString();
  }

  if (/yesterday/i.test(text)) {
    now.setDate(now.getDate() - 1);
    return now.toISOString();
  }

  return null;
}
