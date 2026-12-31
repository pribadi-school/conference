'use strict'
const one = selector => document.querySelector(selector)
const all = selector => Array.from(document.querySelectorAll(selector))
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const landing = one('.landing')
let programmeWrites = Promise.resolve()

function notify(message) {
  const toast = one('.toast')
  toast.textContent = message
  toast.hidden = false
  clearTimeout(notify.timeout)
  notify.timeout = setTimeout(() => { toast.hidden = true }, 5000)
}

function homepageMotion() {
  const collage = one('.pdsc-collage-hero')
  if (collage) {
    for (const track of all('[data-hero-photo-count]')) {
      track.style.setProperty('--collage-duration', Math.max(5, Number(track.dataset.heroPhotoCount)) * 6.8 + 's')
    }
    if (window.IntersectionObserver) {
      new IntersectionObserver(([entry]) => collage.toggleAttribute('data-collage-offscreen', !entry.isIntersecting))
        .observe(collage)
    }
  }
  if (reduced.matches) return
  if (window.IntersectionObserver) {
    const observer = new IntersectionObserver(entries=>{
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('on')
        observer.unobserve(entry.target)
      }
    })
    landing.classList.add('reveal')
    all('.landing .rv').forEach(target=>observer.observe(target))
  }
  if (location.hash || scrollY || !window.Element.prototype.animate) return
  try {
    if (sessionStorage.getItem('pdsc:homepage-intro')) return
    sessionStorage.setItem('pdsc:homepage-intro','1')
  } catch {}
  const splash = one('.home-splash')
  const logo = one('.splash-brand')
  const target = one('.masthead .brand-lockup')
  const stop = () => landing.classList.remove('intro','intro-exit')
  landing.classList.add('intro')
  document.addEventListener('focusin',stop,{once:true})
  setTimeout(()=>{
    if (!landing.classList.contains('intro')) return
    const source = logo.getBoundingClientRect()
    const destination = target.getBoundingClientRect()
    landing.classList.add('intro-exit')
    const flight = logo.animate([
      { transform:'none' },
      { transform:`translate(${destination.x-source.x}px, ${destination.y-source.y}px) scale(${destination.width/source.width})` }
    ], { duration:620,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards' })
    flight.finished.then(()=>{ stop(); flight.cancel() },stop)
  },1050)
  splash.addEventListener('pointerdown',stop,{once:true})
}

function navigation() {
  const menu = one('.mobile-nav')
  if (!menu) return
  const sidebar = one('.sidebar')
  if (sidebar) {
    const key = 'pdsc:sidebar:' + location.pathname.split('/')[1]
    try { sidebar.scrollTop = Number(sessionStorage.getItem(key)) || 0 } catch {}
    window.addEventListener('pagehide', () => {
      if (!sidebar.clientHeight) return
      try { sessionStorage.setItem(key,String(sidebar.scrollTop)) } catch {}
    })
  }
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
  const clock = units[0].closest('.countdown,.clock')
  const customClock = one('[data-countdown]')
  const starts = customClock?.dataset.countdown || '2027-02-01T09:00:00+07:00'
  function tick() {
    if (!clock?.isConnected) return
    const seconds = Math.max(0, Math.floor((Date.parse(starts) - Date.now()) / 1000))
    const numbers = [Math.floor(seconds/86400), Math.floor(seconds/3600)%24, Math.floor(seconds/60)%60, seconds%60]
    units.forEach((el,i) => { el.textContent = String(numbers[i]).padStart(2,'0') })
    if (seconds) setTimeout(tick, 1000)
    else {
      const finished = Date.now() >= Date.parse('2027-02-04T16:05:00+07:00')
      clock.hidden = true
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
  // Landing page only: the day buttons stick under the fixed header.
  const header = one('.landing header')
  const dayTabs = one('.landing .day-tabs')
  if (header && dayTabs) {
    const measure = () => {
      if (!header.querySelector('[aria-expanded=true]')) landing.style.setProperty('--header-h', header.offsetHeight + 'px')
    }
    measure()
    window.addEventListener('resize', measure)
  }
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
    tab.onclick = () => {
      const stuck = header && dayTabs && dayTabs.getBoundingClientRect().top <= header.offsetHeight + 1
      day = tab.dataset.tab
      update()
      if (!stuck) return
      const panel = panels.find(item => item.dataset.panel === day)
      window.scrollTo({ top: panel.getBoundingClientRect().top + scrollY - header.offsetHeight - dayTabs.offsetHeight })
    }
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
  for (const button of all('[data-plan]')) {
    button.onclick = () => {
      button.disabled = true
      programmeWrites = programmeWrites.then(async () => {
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
    programmeWrites.then(() => location.assign(link.href))
  }

  const dialog = one('dialog')
  let opener
  for (const trigger of all('[data-event]')) trigger.onclick = async () => {
    try {
      const response = await fetch('/programme/' + trigger.dataset.event + '?fragment=1')
      if (!response.ok) throw Error('Details unavailable')
      const markup = await response.text()
      if (dialog.open || !trigger.isConnected) return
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
  dialog.onclose = () => {
    if (opener?.isConnected && !opener.closest('[hidden]')) opener.focus()
  }
}

const compactSearch = matchMedia('(max-width:600px)')
function updateSearchHint() {
  const query = one('.query')
  if (query && !one('.admin')) query.placeholder = compactSearch.matches ? 'Search sessions' : 'Search sessions or speakers'
}
compactSearch.addEventListener('change', updateSearchHint)

function initConferencePage() {
  countdown()
  programme()
  updateSearchHint()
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
}

navigation()
if (!one('[data-portal-root]')) initConferencePage()
if (landing) homepageMotion()
