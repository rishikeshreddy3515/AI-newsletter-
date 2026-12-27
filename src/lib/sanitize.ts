/**
 * Validates that an external URL uses http or https; returns '#' otherwise
 * to prevent javascript:/data:/vbscript: URI injection in links.
 */
export function sanitizeHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '#';
  const trimmed = raw.trim();
  if (!trimmed) return '#';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '#';
  } catch {
    return '#';
  }
}

/**
 * Strips executable elements, inline event handlers, and unsafe URI schemes
 * from archived newsletter HTML before rendering with dangerouslySetInnerHTML.
 */
export function sanitizeHtmlNewsletter(html: unknown): string {
  if (typeof html !== 'string' || !html) return '';

  let cleaned = html;

  // Remove dangerous block tags and their inner contents
  const blockTags = [
    'script',
    'iframe',
    'object',
    'embed',
    'svg',
    'math',
    'style',
    'form',
    'noscript',
  ];
  for (const tag of blockTags) {
    cleaned = cleaned.replace(
      new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, 'gi'),
      ''
    );
    cleaned = cleaned.replace(new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi'), '');
  }

  // Remove void dangerous tags
  cleaned = cleaned.replace(/<(meta|link|base|input|button|textarea|select)\b[^>]*\/?>/gi, '');

  // Strip inline event handlers (onClick=..., onload=..., etc.) and srcdoc/formaction
  cleaned = cleaned.replace(
    /\s+(?:on[a-z]+|srcdoc|formaction)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ''
  );

  // Neutralize javascript:, vbscript:, or data: URIs inside href/src
  cleaned = cleaned.replace(
    /\b(href|src)\s*=\s*(["'])\s*(?:javascript|vbscript|data)\s*:[\s\S]*?\2/gi,
    '$1="#"'
  );
  cleaned = cleaned.replace(
    /\b(href|src)\s*=\s*(?:javascript|vbscript|data)\s*:[^\s>]+/gi,
    '$1="#"'
  );

  return cleaned;
}
