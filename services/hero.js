// @ts-check
// The prompt remains selectable without clipboard access or JavaScript.
const button = document.querySelector('[data-copy]');
const promptText = document.getElementById('prompt-text');
const feedback = document.querySelector('[data-feedback]');

if (button instanceof HTMLButtonElement && promptText && feedback && navigator.clipboard?.writeText) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    feedback.textContent = '';
    try {
      await navigator.clipboard.writeText(promptText.textContent?.trim() ?? '');
      feedback.textContent = 'Copied. Paste into Claude.';
    } catch {
      feedback.textContent = 'Select the text and copy it manually.';
    }
  });
}
