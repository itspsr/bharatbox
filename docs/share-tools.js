// Keep estimates in the fragment so the hosting server never receives the inputs.
(() => {
  const button = document.getElementById('share-tool')
  const result = document.getElementById('share-result')
  const cost = document.getElementById('cost')
  const fields = cost ? Array.from(cost.querySelectorAll('input')) : []
  function clear() {
    result.hidden = true
    result.value = ''
    button.textContent = cost ? 'Share estimate' : 'Invite a friend to test Pocket Server'
  }
  if (cost) {
    const values = location.hash.match(/^#calculator=([0-9.,]+)$/)?.[1].split(',')
    if (values?.length === fields.length && fields.every((input,i) => {
      const probe = input.cloneNode()
      probe.value = values[i]
      return probe.checkValidity()
    })) {
      fields.forEach((input,i) => { input.value = values[i] })
      cost.dispatchEvent(new Event('input'))
      document.getElementById('calculator').scrollIntoView()
    }
    for (const event of ['input','reset']) cost.addEventListener(event, () => {
      clear()
      if (location.hash.startsWith('#calculator=')) history.replaceState(null,'','#calculator')
    })
  }
  button.onclick = async () => {
    if (cost && !cost.reportValidity()) return
    const url = cost ? location.origin + location.pathname + '#calculator=' + fields.map(f=>f.valueAsNumber).join(',') :
      'https://itspsr.github.io/bharatbox/phone.html'
    const text = cost ? 'Compare my estimated storage costs on BharatBox' :
      'Got a spare Android phone? Try one sample photo on trusted Wi-Fi with Pocket Server beta. Keep your pairing QR private. Report results at https://github.com/itspsr/bharatbox/issues/28'
    if (navigator.share) {
      try { await navigator.share({text,url}); return }
      catch (error) { if (error.name === 'AbortError') return }
    }
    result.value = cost ? url : text + ' ' + url
    result.hidden = false
    try { await navigator.clipboard.writeText(result.value); button.textContent = 'Copied ✓' }
    catch { result.select(); button.textContent = 'Selected for manual copy' }
  }
})()
