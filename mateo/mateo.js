// @ts-check
// The founder's page (/mateo/): one convenience, a button that copies his address. The page reads and works without
// this file: the button is hidden in the markup and shown here only when the browser can copy.
const button = document.querySelector('.founder-copy');
if (button instanceof HTMLButtonElement && navigator.clipboard) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy ?? '');
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select the address to copy it';
    }
    setTimeout(() => { button.textContent = 'Copy address'; }, 2400);
  });
}
