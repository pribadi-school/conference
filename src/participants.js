const hero = require('./hero-photos')
const { randomBytes } = require('node:crypto')
const path = require('node:path')
const { redeem,windowOpen } = require('./attendance')
const { attendanceDays,eligibility,participantCertificate,certificateFor } = require('./certificates')
const { downloadCertificate } = require('./certificate-pdf')
const { conferenceSettings } = require('./conference-settings')
const { programme, summary, schedule, savePick, initials, languages } = require('./programme')
const { navItems, steps, stats, faqs } = require('./copy')
const { dailyPage } = require('./daily-routes')

const fields = { certificate_name: 150, institution: 180, occupation: 100, city: 100 }
const sections = ['Home', 'About', 'Keynotes', 'Programme', 'How to join', 'FAQ']
  .map((label, i) => ({ label, href: '#' + ['top','about','keynotes','programme','how','faq'][i] }))

function formValues(body) {
  return Object.fromEntries(Object.keys(fields).map(key => [
    key, typeof body[key] === 'string' ? body[key].trim().replace(/\s+/g, ' ') : ''
  ]))
}

function participantRoutes(app, pool, settings, sessionOp) {
  const account = res => res.locals.user?.participant ? res.locals.user.id : null
  const rowsFor = (req, res) => programme(pool, account(res), req.session.picks)
  const csrf = (req, res) => {
    req.session.csrf ||= randomBytes(32).toString('hex')
    res.locals.csrf = req.session.csrf
  }
  function applyVisibility(rows, flags) {
    return rows.filter(row=>flags.show_keynotes==='1' || !row.isKeynote).map(row=>flags.show_titles==='1' ? row : {
      ...row,title:(row.isKeynote?'Keynote':'Session')+' title to be announced',abstract:'The abstract will be published soon.'
    })
  }

  app.get('/', async (req, res) => {
    csrf(req, res)
    const flags = await conferenceSettings(pool)
    const rows = await rowsFor(req, res)
    const plan = summary(rows, flags.programme_public === '1' && flags.show_keynotes === '1')
    const visible = new Map(applyVisibility(rows,flags).map(row=>[row.id,row]))
    const tabs = plan.tabs.map(tab=>({...tab,keynote:visible.get(tab.keynote?.id),sessions:tab.sessions.map(row=>visible.get(row.id)).filter(Boolean)}))
    res.render('main', { ...plan, tabs, flags, schedule, sections, steps, stats, faqs, registered: !!account(res),
      hasTitles: rows.some(r => !r.title.endsWith('to be announced')),
      heroRows: hero.rows(await hero.list(settings)).map(row => row.map(photo =>
        photo.bundled ? app.locals.asset('hero-collage/' + photo.id + '.webp') : '/hero-photos/' + photo.id)) })
  })
  app.get('/programme/:id', async (req, res) => {
    if (!/^\d+$/.test(req.params.id)) return res.sendStatus(404)
    const sessions = await rowsFor(req, res)
    const staff = res.locals.user?.speaker || res.locals.user?.participant
    const flags = await conferenceSettings(pool)
    if (!staff && flags.programme_public !== '1') return res.sendStatus(404)
    const visible = staff ? sessions : applyVisibility(sessions,flags)
    const talk = visible.find(r => r.id === Number(req.params.id))
    if (!talk) return res.sendStatus(404)
    const [[published]] = await pool.execute(`SELECT r.refs,r.related FROM published_session_revisions link
      JOIN session_revisions r ON r.id=link.revision_id AND r.session_id=link.session_id
      WHERE link.session_id=? AND r.action='submitted'`, [talk.id])
    const metadata = staff || flags.show_titles==='1' ? published : null
    const refs = metadata?.refs || []
    const related = visible.filter(row => metadata?.related.includes(row.id))
    res.render('details', { talk, refs, related, standalone: req.query.fragment !== '1' })
  })
  app.get('/hero-photos/:key', (req, res) => {
    if (!settings.uploadDir || !hero.keyPattern.test(req.params.key)) return res.sendStatus(404)
    res.sendFile(req.params.key, { root: hero.folder(settings), dotfiles: 'deny', cacheControl: false,
      headers: { 'Cache-Control': 'public, max-age=86400' } }, error => {
      if (error && !res.headersSent) res.sendStatus(404)
    })
  })
  app.get('/speakers/:id/photo', async (req, res) => {
    if (!settings.uploadDir || !/^\d+$/.test(req.params.id)) return res.sendStatus(404)
    const [[record]] = await pool.execute(`SELECT p.photo_key FROM published_speakers p
      LEFT JOIN removed_speakers removed ON removed.speaker_id=p.speaker_id
      WHERE p.speaker_id=? AND removed.speaker_id IS NULL`, [req.params.id])
    if (!/^[\w-]+\.(?:jpg|jpeg|png|webp)$/.test(record?.photo_key || '')) return res.sendStatus(404)
    res.sendFile(record.photo_key, { root: path.resolve(settings.uploadDir), dotfiles: 'deny' },
      err => { if (err && !res.headersSent) res.sendStatus(404) })
  })

  app.post('/participant/plan/:id', async (req, res) => {
    const id = Number(req.params.id)
    if (!Number.isSafeInteger(id) || !['true','false'].includes(req.body.add)) return res.sendStatus(400)
    const [[talk]] = await pool.execute("SELECT id FROM sessions WHERE id=? AND kind='session' AND slot_id IS NOT NULL", [id])
    if (!talk) return res.sendStatus(404)
    const add = req.body.add === 'true'
    const uid = account(res)
    if (uid) {
      if (add) await savePick(pool, uid, id)
      else await pool.execute('DELETE FROM plans WHERE user_id=? AND session_id=?', [uid, id])
    } else {
      const selected = new Set(req.session.picks)
      if (add) selected.add(id)
      else selected.delete(id)
      req.session.picks = [...selected]
      await sessionOp(req, 'save')
    }
    const flags = await conferenceSettings(pool)
    const plan = summary(await rowsFor(req, res), flags.programme_public === '1' && flags.show_keynotes === '1')
    res.json({ count: plan.planCount, note: plan.planNote, days: plan.tabs.map(t => t.picked), added: add })
  })

  function login(req, res) {
    if (account(res)) return res.redirect('/participant')
    res.render('login', { registration: false })
  }
  app.get('/login', login)
  app.use('/participant', (req, res, next) => {
    if (account(res)) return next()
    if (req.method === 'GET') return login(req, res)
    res.sendStatus(401)
  })
  app.get('/participant/register', async (req, res) => {
    const [[profile]] = await pool.execute('SELECT user_id FROM participant_profiles WHERE user_id=?', [account(res)])
    if (profile) return res.redirect('/participant')
    if ((await conferenceSettings(pool)).registration_open !== '1') {
      return res.status(403).render('login',{registration:false,registrationClosed:true})
    }
    res.render('login', { registration: true, values: formValues({ certificate_name: res.locals.user.name }), invalid: false })
  })
  app.post('/participant/register', async (req, res) => {
    const [[existing]] = await pool.execute('SELECT user_id FROM participant_profiles WHERE user_id=?',[account(res)])
    if (existing) return res.redirect(303,'/participant')
    if ((await conferenceSettings(pool)).registration_open !== '1') {
      return res.status(403).render('login',{registration:false,registrationClosed:true})
    }
    const values = formValues(req.body)
    if (Object.entries(values).some(([key, value]) => !value || value.length > fields[key])) {
      return res.status(422).render('login', { registration: true, values, invalid: true })
    }
    const uid = account(res)
    await pool.execute(`INSERT INTO participant_profiles (user_id,certificate_name,institution,occupation,city)
      VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE user_id=?`, [uid, ...Object.values(values), uid])
    res.redirect(303, '/participant')
  })

  app.post('/participant/attendance',async (req,res)=>{
    const result = await redeem(pool,settings,account(res),req.body)
    if (result.retry) res.set('Retry-After',String(result.retry))
    if (req.headers.accept?.includes('application/json')) return res.status(result.status).json(result)
    req.session.attendanceResult = result
    await sessionOp(req,'save')
    res.redirect(303,'/participant/watch')
  })

  app.get('/participant/certificate.pdf',async (req,res)=>{
    const certificate = await participantCertificate(pool,settings,account(res))
    if (!certificate) return res.redirect(303,'/participant/certificate')
    await downloadCertificate(res,certificate)
  })

  app.post('/announcements/:id/read', async (req, res) => {
    if (!account(res)) return res.sendStatus(401)
    if (!/^\d+$/.test(req.params.id)) return res.sendStatus(400)
    const uid = account(res)
    await pool.execute(`INSERT INTO announcement_reads (announcement_id,user_id)
      SELECT id,? FROM announcements WHERE id=? AND audience IN ('all','participants') AND published_at<=CURRENT_TIMESTAMP
      ON DUPLICATE KEY UPDATE user_id=?`, [uid, req.params.id, uid])
    res.redirect(303, '/participant/announcements')
  })

  app.get(['/participant','/participant/:page'], async (req, res) => {
    const page = req.params.page || 'welcome'
    if (!navItems.some(([key]) => key === page)) return res.sendStatus(404)
    const uid = account(res)
    const [[profile]] = await pool.execute('SELECT certificate_name AS name FROM participant_profiles WHERE user_id=?', [uid])
    if (!profile) return res.redirect(303, '/participant/register')
    const [news] = await pool.execute(`SELECT a.id,a.title,a.body,a.pinned,
      DATE_FORMAT(DATE_ADD(a.published_at, INTERVAL 7 HOUR),'%e %b %Y') AS date,r.read_at
      FROM announcements a LEFT JOIN announcement_reads r ON a.id=r.announcement_id AND r.user_id=?
      WHERE a.audience IN ('all','participants') AND a.published_at<=CURRENT_TIMESTAMP
      ORDER BY a.pinned DESC,a.published_at DESC,a.id DESC`, [uid])
    const unread = news.filter(n => !n.read_at).length
    const nav = navItems.map(([key, label, icon]) => ({ key, label, icon,
      url: key === 'welcome' ? '/participant' : '/participant/' + key, active: key === page }))
    const rows = await rowsFor(req, res)
    const plan = summary(rows)
    const progress = eligibility(await attendanceDays(pool,uid))
    for (const [i,ring] of plan.dayRings.entries()) {
      const { count,keynote } = progress.days[i]
      ring.v = Math.min(count,5)+'/5'
      ring.off = 163.4*(1-Math.min(count,5)/5)
      ring.color = count>=5 && keynote ? '#22A06B' : '#2F8CFF'
      ring.note = keynote ? 'Keynote attended' : 'Keynote needed'
      ring.aria = ring.label+', '+count+' of 5 sessions attended'
    }
    const certificate = page==='certificate' ? await participantCertificate(pool,settings,uid) :
      page==='dashboard' ? await certificateFor(pool,uid,'participant') : null
    const optionalCount = rows.filter(r => !r.isKeynote && r.picked).length
    const totalAtt = progress.total
    const kpis = [
        { l: 'In your plan', n: plan.planCount, note: (plan.planCount - optionalCount) + ' keynotes + ' + optionalCount + ' sessions', spark: 'M4 46 C24 40 30 20 50 26 S80 44 98 30 S128 10 146 14' },
        { l: 'Attended', n: String(totalAtt), note: 'Confirmed with codes', spark: 'M4 40 C20 44 34 30 52 34 S84 16 100 22 S130 34 146 18' },
        { l: 'Days complete', n: progress.completeDays + '/4', note: '5 sessions a day', spark: 'M4 44 C26 44 30 34 52 34 S76 22 98 22 S124 12 146 10' },
        { l: 'Certificate', n: totalAtt + '/20', note: certificate ? 'Ready to download' : 'Confirmed sessions', spark: 'M4 30 C22 18 36 40 54 30 S86 12 104 26 S132 38 146 22' }
      ]
    const streams = []
    let attendanceResult, codesEnabled, selectedSession
    if (page === 'watch') {
      codesEnabled=(await conferenceSettings(pool)).codes_enabled==='1'
      attendanceResult=req.session.attendanceResult
      if (attendanceResult) delete req.session.attendanceResult
      const [windows]=await pool.query('SELECT session_id,opens_at,closes_at,closed_at FROM session_codes')
      const [[{now}]]=await pool.query('SELECT UTC_TIMESTAMP() AS now')
      const active = windows.filter(item=>windowOpen(item,now)).map(item=>item.session_id)
      selectedSession = attendanceResult?.sessionId || rows.find(row=>active.includes(row.id) && !row.attended)?.id
      const [links] = await pool.query('SELECT day_id,youtube_id FROM streams')
      for (const t of plan.tabs) {
        const video = links.find(s => s.day_id === t.day)?.youtube_id
        streams.push({ day: t.label, date: t.date, video: /^[a-zA-Z0-9_-]{11}$/.test(video || '') ? video : null })
      }
    }
    const daily = page === 'daily' ? await dailyPage(pool, settings, uid, req, 'participant') : {}
    const name = profile.name
    res.render('participant', { page, nav, name, firstName: name.split(' ')[0], initials: initials(name),
      ...daily, kpis, chair: settings.chair, news, unread, ...plan, totalAtt, streams, rows, languages, certificate, attendanceResult, codesEnabled, selectedSession,
      q: typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : '' })
  })
}
module.exports = { participantRoutes }
