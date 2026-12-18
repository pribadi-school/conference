'use strict'
function initSpeakerPage() {
  const speakerForm = one('[data-edit]')
  const countWords = text => (text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) || []).length

  function feedback(message, target = speakerForm?.querySelector('[data-feedback]')) {
    if (!target) return
    target.textContent = message
    target.hidden = !message
  }

  if (speakerForm) {
    const inputs = speakerForm.elements
    const isProfile = speakerForm.hasAttribute('data-profile')
    const csrf = one('meta[name=csrf-token]').content

    for (const field of all('[data-count]')) {
      const type = field.dataset.count
      const counter = one('[data-counter="' + type + '"]')
      const update = () => {
        const count = countWords(field.value)
        const [minimum, maximum] = type === 'bio' ? [80,150] : [30,250]
        counter.textContent = count + ' words · ' + minimum + '–' + maximum
        counter.classList.toggle('word-alert', count > maximum || (count > 0 && count < minimum))
      }
      field.addEventListener('input', update)
      update()
    }

    speakerForm.addEventListener('submit', async event => {
      event.preventDefault()
      if (speakerForm.dataset.saving) return
      const data = new FormData(speakerForm, event.submitter)
      const body = isProfile ? data : new URLSearchParams(data)
      speakerForm.dataset.saving = 'true'
      const target = speakerForm.querySelector('[data-feedback]')
      feedback('Saving…', target)
      target.scrollIntoView({ block: 'nearest' })
      try {
        const response = await fetch(speakerForm.action, {
          method:'POST', headers:{ 'X-CSRF-Token': csrf }, body
        })
        const result = response.headers.get('content-type')?.includes('application/json') ? await response.json() : {}
        if (!response.ok) {
          feedback(result.message || (response.status === 403 ? 'Your session expired. Copy any unsaved work, then sign in again.' : 'Your changes could not be saved.'), target)
          return
        }
        if (speakerForm.isConnected) await navigatePortal(result.url)
      } catch { feedback('Connection interrupted. Your edits are still here. Please try saving again.', target) }
      finally { delete speakerForm.dataset.saving }
    })

    const genInputs = Object.fromEntries(all('[data-gen-input]').map(input => [input.dataset.genInput,input]))
    const genValues = () => Object.fromEntries(Object.entries(genInputs).map(([key,input]) => [key,input.value]))
    const language = () => ({ ID:'Bahasa Indonesia', EN:'English', 'EN/ID':'Mixed' }[inputs.lang?.value] || '')
    for (const kind of ['bio','abstract']) {
      let version = 0
      const pane = one('[data-suggestion="' + kind + '"]')
      if (!pane) continue
      const field = inputs[kind]
      const prefix = kind === 'bio' ? 'bg' : 'ab'
      const output = pane.querySelector('[data-text]')
      for (const button of all('[data-generator="' + kind + '"]')) button.onclick = () => {
        const state = { ...genValues(), lang: language() }
        state.bgName ||= inputs.name?.value || ''
        state.bgRole ||= inputs.role?.value || ''
        const result = kind === 'bio' ? generateBio(state) : generateAbstract(state)
        const error = one('[data-generator-error="' + kind + '"]')
        feedback(result[prefix + 'Msg'], error)
        const text = result[prefix + 'Out']
        if (!text) return
        version++
        pane.querySelector('[data-version]').textContent = 'Version ' + version
        pane.querySelector('[data-word-count]').textContent = countWords(text) + ' words'
        output.textContent = text
        pane.hidden = false
      }
      pane.querySelector('[data-use]').onclick = () => {
        field.value = output.textContent
        field.dispatchEvent(new Event('input'))
        field.focus()
      }
    }

    if (isProfile) {
      const editor = one('.badge-editor')
      const preview = one('[data-badge-photo]')
      const initials = one('[data-badge-initials]')
      let original
      let sourceId = 0
      function drawPhoto() {
        if (!original) return
        preview.src = toneImage(original, Number(inputs.zoom.value), inputs.tone.value)
        preview.hidden = false
        initials.hidden = true
      }
      async function readPhoto(url, tag) {
        const image = new Image()
        image.src = url
        await image.decode()
        if (tag !== sourceId) return
        original = image
        drawPhoto()
      }
      inputs.photo.onchange = async () => {
        const file = inputs.photo.files[0]
        if (!file) return
        if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5*1024*1024) {
          inputs.photo.value = ''
          feedback('Choose a JPEG, PNG or WebP photo up to 5 MB.')
          return
        }
        const url = URL.createObjectURL(file)
        try { await readPhoto(url, ++sourceId); feedback('') }
        catch { inputs.photo.value = ''; feedback('This image could not be opened.') }
        finally { URL.revokeObjectURL(url) }
      }
      for (const input of all('input[name=tone], input[name=zoom]')) input.addEventListener('input', drawPhoto)
      inputs.name.addEventListener('input', () => {
        one('[data-badge-name]').textContent = inputs.name.value
        initials.textContent = inputs.name.value.trim().split(/[\s,]+/).slice(0,2)
          .map(word => Array.from(word)[0]).join('').toUpperCase()
      })
      if (editor.dataset.original) readPhoto(editor.dataset.original, sourceId).catch(() => {})
    } else {
      const titleOut = one('[data-titles-out]')
      const undo = one('[data-title-undo]')
      let originalTitle
      one('[data-titles]').onclick = () => {
        const suggestions = suggestTitles({ title: originalTitle ?? inputs.title.value, lang: language() })
        titleOut.hidden = false
        if (!suggestions.tSug.length) {
          titleOut.textContent = suggestions.tMsg
          return
        }
        originalTitle = suggestions.tOrig
        titleOut.replaceChildren()
        const note = document.createElement('p')
        note.textContent = 'Based on “' + originalTitle + '”. Choose a suggestion or keep your own.'
        titleOut.append(note)
        for (const value of suggestions.tSug) {
          const row = document.createElement('div')
          row.className = 'generator-row'
          const text = document.createElement('span')
          text.textContent = value
          const use = document.createElement('button')
          use.type = 'button'
          use.className = 'action btn'
          use.textContent = 'Use'
          use.setAttribute('aria-label', 'Use title: ' + value)
          use.onclick = () => {
            inputs.title.value = value
            undo.hidden = false
            inputs.title.focus()
          }
          row.append(text,use)
          titleOut.append(row)
        }
      }
      undo.onclick = () => {
        inputs.title.value = originalTitle
        undo.hidden = true
        inputs.title.focus()
      }
      inputs.title.addEventListener('input', () => {
        originalTitle = undefined
        titleOut.hidden = true
        undo.hidden = true
      })
      const refs = JSON.parse(inputs.refs.value)
      const related = JSON.parse(inputs.related.value)
      const options = one('[data-related]')
      function renderList(key, items, describe) {
        const list = one('[data-list="' + key + '"]')
        inputs[key].value = JSON.stringify(items)
        list.replaceChildren()
        for (const [index,item] of items.entries()) {
          const row = document.createElement('div')
          row.className = 'generator-row'
          const text = document.createElement('span')
          text.textContent = describe(item)
          const remove = document.createElement('button')
          remove.className = 'action btn'
          remove.type = 'button'
          remove.textContent = 'Remove'
          remove.onclick = () => { items.splice(index,1); renderList(key,items,describe) }
          row.append(text,remove)
          list.append(row)
        }
      }
      const refLabel = ref => ref.type + ' · ' + ref.text
      const relLabel = id => Array.from(options.options).find(option => Number(option.value) === id)?.textContent || 'Session ' + id
      one('[data-add-ref]').onclick = () => {
        const input = one('[data-ref-text]')
        const text = input.value.trim()
        const type = one('[data-ref-type]').value
        if (!text || refs.length >= 20) { input.focus(); return }
        if (type === 'Link') {
          let valid = false
          try { const url = new URL(text); valid = /^https?:$/.test(url.protocol) && !url.username && !url.password } catch {}
          if (!valid) {
            input.setCustomValidity('Enter an http or https address.')
            input.reportValidity()
            return
          }
        }
        refs.push({ type,text })
        input.value = ''
        input.focus()
        renderList('refs', refs, refLabel)
      }
      one('[data-ref-text]').oninput = event => event.target.setCustomValidity('')
      renderList('refs', refs, refLabel)
      if (options) {
        one('[data-connect]').onclick = () => {
          const id = Number(options.value)
          if (!id || related.includes(id) || related.length >= 20) return
          related.push(id)
          options.value = ''
          options.focus()
          renderList('related', related, relLabel)
        }
        renderList('related', related, relLabel)
      }
    }
  }

  const libraryQuery = one('[data-library-query]')
  if (libraryQuery) {
    const themes = all('[data-theme]')
    libraryQuery.oninput = () => {
      const query = libraryQuery.value.trim().toLowerCase()
      let match = false
      for (const item of themes) {
        item.hidden = !item.textContent.toLowerCase().includes(query)
        item.open = Boolean(query && !item.hidden)
        match ||= !item.hidden
      }
      one('[data-library-empty]').hidden = match
    }
  }
}
