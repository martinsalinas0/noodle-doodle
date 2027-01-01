/** Closes the text editor, which saves the text, even if something else has the focus. */
export function finishTyping(): void {
  const editor = document.querySelector<HTMLElement>(".text-editor");
  editor?.focus({ preventScroll: true });
  editor?.blur();
}
