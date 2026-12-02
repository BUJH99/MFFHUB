/** Spreadsheet-safe, Unicode CSV shared by roster, comparison and score exports. */
export function analysisCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]) {
  const cell = (value: unknown) => {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^\s*[=+\-@]|^[\t\r\n]/.test(text)) text = "'" + text;
    return '"' + text.replace(/"/g, '""') + '"';
  };
  return '\uFEFF' + [headers, ...rows].map(values => values.map(cell).join(',')).join('\r\n');
}
