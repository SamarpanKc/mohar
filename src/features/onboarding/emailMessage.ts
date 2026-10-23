export type EmailPart = { mimeType?: string; body?: { data?: string }; parts?: EmailPart[] };
export function decodeEmail(data: string): string {
  const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
  const bytes = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return decodeURIComponent(Array.from(bytes, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join(''));
}
export function emailText(part: EmailPart): string {
  const collect = (node: EmailPart, mime: string): string[] => [
    ...(node.mimeType === mime && node.body?.data ? [decodeEmail(node.body.data)] : []),
    ...(node.parts ?? []).flatMap(child => collect(child, mime)),
  ];
  const plain = collect(part, 'text/plain').join(' ');
  if (plain) return plain;
  return collect(part, 'text/html').join(' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/\s+/g, ' ').trim();
}
export function emailAddress(header: string): string {
  return (/<([^<>]+)>/.exec(header)?.[1] ?? header).trim().toLowerCase();
}

