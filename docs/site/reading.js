(() => {
  const root = document.documentElement
  const button = document.querySelector('header button')
  function set(mode) {
    root.dataset.mode = mode
    button.setAttribute('aria-pressed', String(mode === 'dark'))
  }
  let mode
  try { mode = localStorage.getItem('bb-theme') } catch {}
  set(mode || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
  button.onclick = () => {
    set(root.dataset.mode === 'dark' ? 'light' : 'dark')
    try { localStorage.setItem('bb-theme',root.dataset.mode) } catch {}
  }
})()
