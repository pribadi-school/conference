'use strict'
const one = selector => document.querySelector(selector)
const all = selector => Array.from(document.querySelectorAll(selector))
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const landing = one('.landing')

function notify(message) {
  const toast = one('.toast')
  toast.textContent = message
  toast.hidden = false
  clearTimeout(notify.timeout)
  notify.timeout = setTimeout(() => { toast.hidden = true }, 5000)
}

function reveal() {
  if (!window.IntersectionObserver || reduced.matches) return
  document.documentElement.classList.add('animate')
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      const el = entry.target
      const index = Array.from(el.parentElement.children).indexOf(el)
      el.style.transitionDelay = Math.min(index, 5) * 0.12 + 's'
      el.classList.add('on')
      observer.unobserve(el)
    }
  })
  all('.rv').forEach(el => observer.observe(el))
  if (!matchMedia('(hover:hover) and (pointer:fine)').matches) return
  for (const el of all('.tilt')) {
    el.addEventListener('pointermove', event => {
      const rect = el.getBoundingClientRect()
      const x = (event.clientX - rect.left) / rect.width
      const y = (event.clientY - rect.top) / rect.height
      el.style.transform = 'perspective(900px) rotateX(' + ((0.5-y)*10) + 'deg) rotateY(' + ((x-0.5)*12) + 'deg) translateY(-4px)'
      el.style.setProperty('--gx', x*100 + '%')
      el.style.setProperty('--gy', y*100 + '%')
    })
    el.addEventListener('pointerleave', () => { el.style.transform = '' })
  }
}

function decorate() {
  const canvas = one('#setCanvas')
  if (document.hidden || reduced.matches || !canvas || matchMedia('(max-width: 600px)').matches || navigator.connection?.saveData ||
      navigator.hardwareConcurrency <= 2 || navigator.deviceMemory <= 2) return
  function script(src, ready) {
    const tag = document.createElement('script')
    tag.src = src
    if (ready) tag.onload = ready
    document.head.appendChild(tag)
  }
  const assets = one('script[data-three]')?.dataset
  if (assets) script(assets.three, () => script(assets.scene))
}

function splash() {
  if (location.hash || reduced.matches || window.scrollY) return
  const logo = one('#setSpl')
  const target = one('#setHdr')
  landing.classList.add('wait')
  setTimeout(() => {
    const a = logo.getBoundingClientRect()
    const b = target.getBoundingClientRect()
    landing.classList.add('flying')
    requestAnimationFrame(() => requestAnimationFrame(() => {
      logo.style.transform = 'translate(' + (b.x-a.x) + 'px,' + (b.y-a.y) + 'px) scale(' + b.width/a.width + ')'
    }))
  }, 1900)
  setTimeout(() => landing.classList.remove('wait', 'flying'), 2980)
}

function navigation() {
  const menu = one('.mobile-nav')
  if (!menu) return
  const toggle = one('.nav-toggle,.mobile-toggle')
  const shade = one('.mobile-shade')
  function show(open) {
    menu.hidden = !open
    if (shade) shade.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
  }
  toggle.onclick = () => show(menu.hidden)
  menu.onclick = () => show(false)
  if (shade) shade.onclick = () => { show(false); toggle.focus() }
  document.addEventListener('keydown', e => {
    if (!menu.hidden && e.key === 'Escape') { show(false); toggle.focus() }
  })
  if (!landing) return
  const dots = all('.dot-link')
  function scroll() {
    one('header').classList.toggle('scrolled', scrollY > 40)
    const active = dots.filter(dot => one(dot.hash).getBoundingClientRect().top < innerHeight * .45).pop()
    for (const dot of dots) {
      if (dot === active) dot.setAttribute('aria-current', 'location')
      else dot.removeAttribute('aria-current')
    }
  }
  scroll()
  window.addEventListener('scroll', scroll, { passive:true })
}

function countdown() {
  const units = all('[data-clock]')
  if (!units.length) return
  const customClock = one('[data-countdown]')
  const starts = customClock?.dataset.countdown || '2027-02-01T09:00:00+07:00'
  function tick() {
    const seconds = Math.max(0, Math.floor((Date.parse(starts) - Date.now()) / 1000))
    const numbers = [Math.floor(seconds/86400), Math.floor(seconds/3600)%24, Math.floor(seconds/60)%60, seconds%60]
    units.forEach((el,i) => { el.textContent = String(numbers[i]).padStart(2,'0') })
    if (seconds) setTimeout(tick, 1000)
    else {
      const finished = Date.now() >= Date.parse('2027-02-04T16:05:00+07:00')
      one('.countdown,.clock').hidden = true
      const copy = one('.open-title')
      if (copy && !customClock) copy.textContent = finished ? 'Thank you for joining PDSC 2027.' : 'The conference is underway.'
    }
  }
  tick()
}

function programme() {
  const tabs = all('[data-tab]')
  if (!tabs.length) return
  const query = one('.query')
  const panels = all('[data-panel]')
  let language = 'All'
  let day = '1'
  function update(searchAll = false) {
    const q = query?.value.trim().toLowerCase() || ''
    const matches = new Set()
    for (const panel of panels) {
      for (const row of panel.querySelectorAll('[data-kind]')) {
        const include = (language === 'All' || row.dataset.language === language || row.dataset.kind === 'keynote')
        row.hidden = !include || !row.textContent.toLowerCase().includes(q)
        if (!row.hidden) matches.add(panel.dataset.panel)
      }
    }
    if (searchAll && !matches.has(day) && matches.size) day = matches.values().next().value
    for (const tab of tabs) {
      tab.setAttribute('aria-selected', String(tab.dataset.tab === day))
      tab.tabIndex = tab.dataset.tab === day ? 0 : -1
    }
    for (const panel of panels) panel.hidden = panel.dataset.panel !== day
    if (query) one('.empty').hidden = matches.has(day)
  }
  for (const [index, tab] of tabs.entries()) {
    tab.onclick = () => { day = tab.dataset.tab; update() }
    tab.onkeydown = e => {
      const pos = { ArrowRight:index+1, ArrowLeft:index-1, Home:0, End:tabs.length-1 }[e.key]
      if (pos === undefined) return
      e.preventDefault()
      const target = tabs[(pos + tabs.length) % tabs.length]
      target.click()
      target.focus()
    }
  }
  for (const filter of all('[data-lang]')) {
    filter.onclick = () => {
      language = filter.dataset.lang
      for (const el of all('[data-lang]')) el.setAttribute('aria-pressed', String(filter === el))
      update(true)
    }
  }
  if (query) {
    query.oninput = () => update(true)
    query.form.onsubmit = e => { e.preventDefault(); update(true) }
  }
  update(true)

  // Serialize rapid guest selections so each write sees the last saved session.
  let pending = Promise.resolve()
  for (const button of all('[data-plan]')) {
    button.onclick = () => {
      button.disabled = true
      pending = pending.then(async () => {
        const csrf = one('meta[name=csrf-token]').content
        const add = button.getAttribute('aria-pressed') !== 'true'
        const response = await fetch('/participant/plan/' + button.dataset.plan, {
          method:'POST', body:new URLSearchParams({ csrf, add })
        })
        if (!response.ok) throw Error('Could not save')
        const result = await response.json()
        button.setAttribute('aria-pressed', String(result.added))
        button.textContent = result.added ? 'Added ✓' : landing ? '+ Add to my plan' : '+ Add'
        if (landing) {
          one('[data-plan-count]').textContent = result.count
          one('.plan-note').textContent = result.note
        }
        all('[data-chip]').forEach((el,i) => {
          el.textContent = 'D' + (i+1) + ' · ' + result.days[i] + '/5'
          el.classList.toggle('complete',result.days[i] >= 5)
        })
      }).catch(() => notify('Your plan could not be saved. Please reload and try again.'))
        .finally(() => { button.disabled = false })
    }
  }
  for (const link of all('a[href="/login"]')) link.onclick = event => {
    if (!one('[data-plan]:disabled')) return
    event.preventDefault()
    pending.then(() => location.assign(link.href))
  }

  const dialog = one('dialog')
  let opener
  for (const trigger of all('[data-event]')) trigger.onclick = async () => {
    try {
      const response = await fetch('/programme/' + trigger.dataset.event + '?fragment=1')
      if (!response.ok) throw Error('Details unavailable')
      const markup = await response.text()
      if (dialog.open) return
      dialog.innerHTML = markup
      opener = trigger
      dialog.showModal()
    } catch { notify('Unable to load speaker details. Please try again.') }
  }
  dialog.onclick = event => {
    if (event.target === dialog || event.target.closest('.detail-close')) {
      event.preventDefault()
      dialog.close()
    }
  }
  dialog.addEventListener('close', () => {
    if (opener?.isConnected && !opener.closest('[hidden]')) opener.focus()
  })
}

for (const button of all('[data-video]')) {
  button.onclick = () => {
    const frame = document.createElement('iframe')
    frame.src = 'https://www.youtube-nocookie.com/embed/' + button.dataset.video
    frame.title = 'PDSC 2027 · ' + button.parentNode.querySelector('.stream-day').textContent
    frame.allowFullscreen = true
    one('#player').replaceChildren(frame)
    frame.scrollIntoView({ block:'center' })
  }
}
if (one('.query') && !one('.admin')) {
  const compact = matchMedia('(max-width:600px)')
  const setHint = () => { one('.query').placeholder = compact.matches ? 'Search sessions' : 'Search sessions or speakers' }
  setHint()
  compact.addEventListener('change', setHint)
}
if (landing) splash()
navigation()
countdown()
programme()
reveal()
if (window.requestIdleCallback) requestIdleCallback(decorate, { timeout:1200 })
else setTimeout(decorate, 200)

const attendanceForm = one('[data-attendance]')
if (attendanceForm) attendanceForm.onsubmit = async event => {
  event.preventDefault()
  const button = attendanceForm.querySelector('[type=submit]')
  const output = attendanceForm.querySelector('[role=status]')
  const session = attendanceForm.elements.session
  if (button.disabled) return
  button.disabled=true
  button.textContent='Checking…'
  try {
    const response=await fetch(attendanceForm.action,{
      method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams(new FormData(attendanceForm))
    })
    const result=response.headers.get('Content-Type')?.includes('application/json') ? await response.json() : null
    output.textContent=result?.message || 'Sign in again before confirming attendance.'
    output.classList.toggle('accepted',response.ok)
    output.classList.toggle('denied',!response.ok)
    if(response.ok){
      attendanceForm.elements.code.value=''
      const option=Array.from(session.options).find(item=>Number(item.value)===result.sessionId)
      if(option && !option.textContent.trim().endsWith('✓')) option.textContent=option.textContent.trim()+' ✓'
      if(result.eligible) attendanceForm.querySelector('.attendance-certificate').hidden=false
    }
  } catch {
    output.textContent='Could not confirm attendance. Check your connection and try again.'
    output.classList.remove('accepted')
    output.classList.add('denied')
  } finally {
    output.hidden=false
    button.disabled=false
    button.textContent='Confirm'
  }
}
