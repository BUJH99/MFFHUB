

function csvEscape(value: unknown) {
  const text = Array.isArray(value) ? `{${value.map((item) => `"${String(item).replace(/"/g, '\\"')}"`).join(',')}}` : value == null ? '' : String(value);
  return /[",\n{}]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Decode quoted CSV records, including embedded newlines and doubled quotes. */
export function parseCsv(source: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') { cell += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"') quoted = true;
    else if (character === ',') { row.push(cell); cell = ''; }
    else if (character === '\n') {
      row.push(cell.replace(/\r$/, ''));
      if (row.some(value => value.length > 0)) rows.push(row);
      row = []; cell = '';
    } else cell += character;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

export function toCsv<T extends object>(rows: T[], columns: (keyof T | string)[]) {
  const keys = columns.map(String);
  return [keys.join(','), ...rows.map((row) => {
    const record = row as Record<string, unknown>;
    return keys.map((col) => csvEscape(record[col])).join(',');
  })].join('\n') + '\n';
}
