/** Lets the browser save a text as a file, as if it came from a download link. */
export function saveFile(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start reading only after this turn
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
