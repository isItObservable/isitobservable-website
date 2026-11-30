// Buttondown signup: keep subscribers on the page by loading the confirmation in a small popup
// window (Buttondown's canonical embed). The form already targets the "buttondown" window and POSTs
// there, so this works without JS too — it just sizes/focuses the popup when JS is on.
for (const form of document.querySelectorAll<HTMLFormElement>('form[data-buttondown]')) {
  form.addEventListener('submit', () => {
    window.open('', 'buttondown', 'width=520,height=640,menubar=no,toolbar=no,location=no,status=no');
  });
}

export {};
