const COLUMNS = [
  ['id', 'ID', 26],
  ['name', 'NAME', 28],
  ['category', 'CATEGORY', 14],
  ['free_type', 'FREE', 10],
  ['limits', 'LIMITS', 52],
];

function cell(value, max) {
  const text = value == null || value === '' ? '-' : String(value).replace(/\s+/g, ' ');
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function formatTable(entries) {
  const rows = entries.map((entry) =>
    COLUMNS.map(([key, , max]) => cell(key === 'free_type' ? entry.free_type : entry[key], max)),
  );
  const widths = COLUMNS.map(([, label, max], index) =>
    Math.min(max, Math.max(label.length, ...rows.map((row) => row[index].length))),
  );
  const line = (values) => values.map((value, index) => value.padEnd(widths[index])).join('  ').trimEnd();
  return [line(COLUMNS.map(([, label]) => label)), ...rows.map(line)].join('\n');
}

export function formatShow(entry) {
  const lines = [
    `${entry.id}  ${entry.name}`,
    `category: ${entry.category}`,
    `url: ${entry.url}`,
    `summary: ${entry.summary}`,
    `free_type: ${entry.free_type}`,
    `limits: ${entry.limits ?? '-'}`,
    `access: ${(entry.access ?? []).join(', ') || '-'}`,
    `requires: account=${entry.requires?.account ?? '-'} credit_card=${entry.requires?.credit_card ?? '-'} phone=${entry.requires?.phone ?? '-'}`,
    `api: openai_compatible=${entry.api?.openai_compatible ?? '-'} keyless=${entry.api?.keyless ?? '-'} base_url=${entry.api?.base_url ?? '-'}`,
    `tos: ${entry.tos ?? '-'}`,
    `status: ${entry.status}  last_verified: ${entry.last_verified ?? '-'}`,
    `page: ${entry.page_url ?? '-'}`,
  ];
  if (entry.evidence?.length) {
    lines.push('evidence:');
    for (const item of entry.evidence) {
      lines.push(`- ${item.url}${item.quote ? `\n  "${item.quote}"` : ''}${item.note ? `\n  ${item.note}` : ''}`);
    }
  }
  return lines.join('\n');
}

function envName(id) {
  return String(id).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

export function formatEnv(entries) {
  return entries.map((entry) => `${envName(entry.id)}_BASE_URL=${entry.api.base_url}`).join('\n');
}

export function format9Routerx(entries) {
  return JSON.stringify(
    {
      version: 1,
      links: entries.map((entry) => ({
        prov: `openai-compatible-chat-${entry.id}`,
        url: entry.api.base_url,
        api: [],
        keys: [],
        models: 'free',
        prefix: entry.id,
        name: entry.name,
        note: [entry.summary, entry.limits && `Limits: ${entry.limits}`, `Signup: ${entry.url}`]
          .filter(Boolean)
          .join(' '),
        type: 'openai-compatible',
        apiType: 'chat',
      })),
    },
    null,
    2,
  );
}
