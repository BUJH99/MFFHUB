/** Download is initiated only by an explicit UI action; analysis never writes input data. */
export function downloadAnalysisText(filename: string, text: string) {
  downloadBlob(filename, new Blob([text], { type: 'text/csv;charset=utf-8;' }));
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
