const { participantCertificate,speakerCertificate,speakerCandidates,enqueueCertificate } = require('./certificates')
const { downloadCertificate } = require('./certificate-pdf')
const { transaction } = require('./db')
const { audit } = require('./accounts')
const { lockRoster, addRosterSpeaker } = require('./speaker-roster')
const { EditError } = require('./speaker-content')
const { saveQuestion } = require('./daily')
const { dailyPage, dailySubmit } = require('./daily-routes')
const { photoRoot,keyPattern,maxSize } = require('./speaker-photos')
const multer = require('multer')
const hero = require('./hero-photos')
const { submissions, reviewPage, changeReview } = require('./committee-review')
const { conferenceSettings, saveSettings, resources } = require('./conference-settings')
const { participants, participantCsv, overview, statuses } = require('./committee-report')
const { text, integer, localInput, youtubeId, programmeEdit, moveSession, productionEdit, configureCode,
  decryptCode, rosterInvite, announcement, resourceEdit, resourceVersion } = require('./committee-operations')

const navItems = [
  ['home','Dashboard','M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z'],
  ['daily','Daily Challenge','M3 5h18v16H3zM3 10h18M8 3v4m8-4v4m-7 9 2 2 4-4'],
  ['hero','Hero Photos','M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01'],
  ['submissions','Submissions','M6 3h9l4 4v14H6zM9 11h7m-7 4h7'],
  ['video','Rehearsal And Video','M3 6h14v12H3zm14 4 4-2v8l-4-2'],
  ['programme','Programme','M3 5h18v16H3zM3 10h18M8 3v4m8-4v4'],
  ['streams','Stream And Codes','M2 6h20v12H2zm8 3 5 3-5 3z'],
  ['announcements','Announcements','M3 10h6l10-5v14l-10-5H3zm4 4 2 6'],
  ['participants','Participants','M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM5 21a7 7 0 0 1 14 0'],
  ['certificates','Certificates','M12 3a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm-4 10-1 8 5-3 5 3-1-8'],
  ['resources','Resources','M4 4h7l1 2 1-2h7v15h-7l-1 2-1-2H4z'],
  ['quiz','Quiz Bank','M4 4h16v16H4zm5 5a3 3 0 1 1 4 2.8c-1 .5-1 1-1 2.2m0 3h.01'],
  ['settings','Settings','M4 7h16M4 12h16M4 17h16M8 5v4m7 1v4m-5 1v4']
]
const format = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Jakarta',dateStyle:'medium',timeStyle:'short'})
const when = value => value ? format.format(value)+' WIB' : '—'
const audienceLabel = { all:'Everyone',speakers:'All speakers',participants:'All participants' }

function committeeRoutes(app,pool,settings) {
  function screen(res,page,extra = {}) {
    res.render('participant',{ committee:true, name:res.locals.user.name, initials:'AD', page,
      q:'', unread:0, when, audienceLabel, localInput, saved:false,
      nav:navItems.map(([key,label,icon])=>({key,label,icon,active:page===key,url:key==='home'?'/admin':'/admin/'+key})), ...extra })
  }
  function error(res,failure,back='/admin') {
    screen(res.status(failure.status),'error',{message:failure.message,back})
  }
  function write(action,returnTo,work) {
    return async (req,res,next) => {
      try {
        const uid = res.locals.user.id
        await transaction(pool,async db=> {
          await work(db,req,uid)
          await audit(db,uid,'committee.'+action)
        })
        res.redirect(303,returnTo(req))
      } catch (failure) {
        if (failure instanceof EditError) return error(res,failure,returnTo(req))
        next(failure)
      }
    }
  }
  const pageUrl = (page,req) => '/admin/'+page+'?day='+Math.max(1,Math.min(4,Number(req.body.day)||1))+'&saved=1'
  const editSettings = (action,page,callback) => write(action,()=>'/admin/'+page+'?saved=1',
    (db,req)=>saveSettings(db,callback(req.body)))

  const heroUpload = multer({ limits: { fileSize: maxSize, files: 20, fields: 2, parts: 22 } }).array('photos')
  app.post('/admin/hero', (req,res,next) => heroUpload(req,res,async error => {
    if (error) return res.status(422).json({ message: 'Choose up to 20 photos, 5 MB each.' })
    try {
      await hero.add(settings, (req.files || []).map(file => file.buffer))
      await audit(pool, res.locals.user.id, 'committee.hero.add')
      res.json({ url: '/admin/hero?saved=1' })
    } catch (failure) {
      if (failure instanceof EditError) return res.status(failure.status).json({ message: failure.message })
      next(failure)
    }
  }))
  app.post('/admin/hero/remove', async (req,res,next) => {
    try {
      await hero.remove(settings, String(req.body.id || ''))
      await audit(pool, res.locals.user.id, 'committee.hero.remove')
      res.redirect(303, '/admin/hero?saved=1')
    } catch (failure) { if (failure instanceof EditError) return error(res,failure,'/admin/hero'); next(failure) }
  })

  app.get('/admin/daily', async (req,res) => {
    screen(res,'daily',await dailyPage(pool, settings, res.locals.user.id, req, 'admin'))
  })
  app.post('/admin/daily/:action', dailySubmit(pool, settings, 'admin'))

  app.get('/admin/submissions/live',async(req,res)=> {
    const {profiles,sessions,topics} = await submissions(pool)
    res.render('admin/live',{profiles:profiles.filter(row=>row.revision_id).slice(0,12),
      sessions:[...sessions,...topics].filter(row=>row.revision_id).sort((a,b)=>b.created_at-a.created_at).slice(0,12),when,
      epoch:new Date().toISOString()})
  })
  app.get('/admin/revisions/:kind/:id',async(req,res,next)=>{
    try { screen(res,'review',{ ...await reviewPage(pool,req.params.kind,integer(req.params.id)),saved:req.query.saved==='1' }) }
    catch (failure) { if (failure instanceof EditError) return error(res,failure,'/admin/submissions'); next(failure) }
  })
  app.post('/admin/revisions/:kind/:id/:action',async(req,res,next)=>{
    const {kind,id,action} = req.params
    const back = '/admin/revisions/'+encodeURIComponent(kind)+'/'+encodeURIComponent(id)
    try {
      await changeReview(pool,res.locals.user.id,kind,integer(id),action,req.body)
      res.redirect(303,back+'?saved=1')
    } catch (failure) { if (failure instanceof EditError) return error(res,failure,back); next(failure) }
  })
  app.get('/admin/revisions/profile/:id/photo',async(req,res)=>{
    const [[row]] = await pool.execute('SELECT photo_key FROM speaker_revisions WHERE id=?',[req.params.id])
    if (!keyPattern.test(row?.photo_key || '')) return res.sendStatus(404)
    res.sendFile(row.photo_key,{root:photoRoot(settings),dotfiles:'deny'},failure=>{
      if(failure && !res.headersSent) res.sendStatus(404)
    })
  })
  app.post('/admin/roster',write('roster.create',()=>'/admin/submissions?saved=1',async (db,req)=>{
    const displayName=text(req.body,'name',255)
    const field=text(req.body,'field',255)
    if (!displayName) throw new EditError('Enter the speaker’s name.')
    await lockRoster(db)
    const id=await addRosterSpeaker(db,displayName,field||null)
    if (req.body.email) await rosterInvite(db,id,{email:req.body.email,active:'1'})
  }))
  app.post('/admin/roster/:id',write('roster.save',()=>'/admin/submissions?saved=1',async (db,req)=>{
    await lockRoster(db)
    await rosterInvite(db,integer(req.params.id),req.body)
  }))
  for (const [kind,route,page,table,idColumn,removed,key] of [
    ['speaker','roster','submissions','speakers','id','removed_speakers','speaker_id'],
    ['participant','participants','participants','participant_profiles','user_id','removed_participants','user_id']
  ]) {
    for (const action of ['remove','restore']) {
      app.post(`/admin/${route}/:id/${action}`,write(kind+'.'+action,()=>'/admin/'+page+'?access='+action,async(db,req)=>{
        const id=integer(req.params.id)
        if (kind==='speaker') await lockRoster(db)
        const [[target]]=await db.execute(`SELECT ${idColumn} FROM ${table} WHERE ${idColumn}=? FOR UPDATE`,[id])
        if (!target) throw new EditError('Account not found.',404)
        if (action==='remove') {
          await db.execute(`INSERT INTO ${removed} (${key}) VALUES (?) ON DUPLICATE KEY UPDATE ${key}=${key}`,[id])
        } else {
          await db.execute(`DELETE FROM ${removed} WHERE ${key}=?`,[id])
        }
      }))
    }
  }
  app.post('/admin/programme/:id/edit',write('programme.edit',req=>pageUrl('programme',req),
    (db,req)=>programmeEdit(db,integer(req.params.id),req.body)))
  app.post('/admin/programme/:id/move',write('programme.move',req=>pageUrl('programme',req),
    (db,req)=>moveSession(db,integer(req.params.id),integer(req.body.day),req.body)))
  app.post('/admin/programme/visibility',write('programme.visibility',req=>pageUrl('programme',req),
    (db,req)=>saveSettings(db,{programme_public:req.body.visible==='1'?'1':'0'})))
  app.post('/admin/video/:id',write('production.save',req=>pageUrl('video',req),
    (db,req)=>productionEdit(db,integer(req.params.id),req.body)))
  app.post('/admin/streams',write('stream.save',req=>pageUrl('streams',req),async(db,req)=>{
    const day=integer(req.body.day)
    const link=text(req.body,'youtube',500)
    const id=youtubeId(link)
    if (link && !id) throw new EditError('Enter a YouTube video or live broadcast URL.')
    const [[exists]]=await db.execute('SELECT id FROM conference_days WHERE id=?',[day])
    if (!exists) throw new EditError('Conference day not found.',404)
    if (!id) await db.execute('DELETE FROM streams WHERE day_id=?',[day])
    else await db.execute('INSERT INTO streams VALUES (?,?) ON DUPLICATE KEY UPDATE youtube_id=?',[day,id,id])
  }))
  app.post('/admin/streams/:id/code',write('code.save',req=>pageUrl('streams',req),
    (db,req)=>configureCode(db,integer(req.params.id),req.body,settings.secret)))
  app.post('/admin/announcements',write('announcement.publish',()=>'/admin/announcements?saved=1',
    (db,req)=>announcement(db,req.body,Boolean(settings.mail?.host && settings.mail?.from))))
  app.post('/admin/resources',write('resource.save',()=>'/admin/resources?saved=1',(db,req)=>resourceEdit(db,req.body)))
  app.post('/admin/quiz/:id',async(req,res,next)=>{
    try {
      const id=req.params.id==='new' ? null : integer(req.params.id)
      await saveQuestion(pool,settings,res.locals.user.id,id,req.body)
      res.redirect(303,'/admin/quiz?saved=1')
    } catch (failure) {
      if (failure instanceof EditError) return error(res,failure,'/admin/quiz')
      next(failure)
    }
  })
  app.post('/admin/settings',editSettings('settings.save','settings',body=>({
    registration_open:body.registration_open==='1'?'1':'0',show_keynotes:body.show_keynotes==='1'?'1':'0',
    show_titles:body.show_titles==='1'?'1':'0',codes_enabled:body.codes_enabled==='1'?'1':'0',banner:text(body,'banner',250)
  })))
  app.post('/admin/certificates',editSettings('certificate.settings','certificates',body=>({
    signatory_one:text(body,'signatory_one',180),signatory_two:text(body,'signatory_two',180)
  })))

  app.post('/admin/certificates/issue/:kind',async(req,res,next)=>{
    const kind=req.params.kind
    if (!['participant','speaker'].includes(kind)) return res.sendStatus(404)
    try {
      const target = req.body.user ? integer(req.body.user) : null
      const candidates = kind==='participant' ? await participants(pool) : await speakerCandidates(pool)
      const eligible = candidates.filter(item=>item.eligible && !item.certificate_id && (!target || item.user_id===target))
      if (target && !eligible.length) throw new EditError('This recipient is ineligible or already has a certificate.',409)
      let count=0
      for(const item of eligible.slice(0,50)){
        const method=kind==='participant'?participantCertificate:speakerCertificate
        if(await method(pool,settings,item.user_id)) count++
      }
      await audit(pool,res.locals.user.id,'committee.certificate.issue.'+kind)
      res.redirect(303,'/admin/certificates?issued='+count)
    } catch(failure){ if(failure instanceof EditError) return error(res,failure,'/admin/certificates');next(failure) }
  })

  app.get('/admin/certificates/:id/pdf',async(req,res)=>{
    if (!/^\d{1,10}$/.test(req.params.id)) return res.sendStatus(404)
    const [[certificate]]=await pool.execute('SELECT * FROM certificates WHERE id=?',[req.params.id])
    if (!certificate) return res.sendStatus(404)
    await downloadCertificate(res,certificate)
  })

  app.post('/admin/certificates/:id/resend',async(req,res,next)=>{
    try{
      if(!settings.mail?.host || !settings.mail?.from) throw new EditError('Set up SMTP before sending certificates.',503)
      await enqueueCertificate(pool,integer(req.params.id),res.locals.user.id)
      res.redirect(303,'/admin/certificates?queued=1')
    } catch(failure){ if(failure instanceof EditError) return error(res,failure,'/admin/certificates');next(failure) }
  })

  app.get('/admin/participants.csv',async(req,res)=>{
    const q=typeof req.query.q==='string'?req.query.q.trim().toLowerCase().slice(0,120):''
    res.attachment('pdsc2027-participants.csv').type('text/csv').send(participantCsv(await participants(pool,q)))
  })

  app.get(['/admin','/admin/:page'],async(req,res)=>{
    const page=req.params.page||'home'
    if (!navItems.some(([key])=>key===page)) return res.sendStatus(404)
    const saved=req.query.saved==='1'
    const q=typeof req.query.q==='string'?req.query.q.trim().slice(0,120):''
    if (page==='hero') {
      const photos=await hero.list(settings)
      return screen(res,page,{saved,q,photos,max:hero.limit,canUpload:Boolean(settings.uploadDir),
        perRow:hero.rows(photos).map(row=>row.length),
        source:photo=>photo.bundled?app.locals.asset('hero-collage/'+photo.id+'.webp'):'/hero-photos/'+photo.id})
    }
    if (page==='quiz') {
      const [questions]=await pool.query('SELECT * FROM quiz_questions ORDER BY id')
      return screen(res,page,{saved,q,questions:questions.filter(item=>item.prompt.toLowerCase().includes(q.toLowerCase()))})
    }
    const {profiles,sessions,topics,removedSpeakers}=await submissions(pool)
    const day=[1,2,3,4].includes(Number(req.query.day))?Number(req.query.day):1
    const flags=await conferenceSettings(pool)
    const locals={saved,q,flags,day,profiles,sessions}
    if (page==='home') Object.assign(locals,await overview(pool,sessions,profiles))
    if (page==='submissions') {
      const match=row=>!q||Object.values(row).some(value=>typeof value==='string'&&value.toLowerCase().includes(q.toLowerCase()))
      const filter=typeof req.query.status==='string'?req.query.status:''
      const states=statuses.map(([label])=>label).concat('Saved')
      const matches=row=>match(row)&&(!filter||row.status===filter)
      Object.assign(locals,{filter,states,profiles:profiles.filter(matches),removedSpeakers:removedSpeakers.filter(match),sessions:sessions.filter(matches),
        topics:topics.filter(matches), liveTopics:topics})
    }
    if (['video','programme','streams'].includes(page)) {
      const [slots]=await pool.execute(`SELECT s.id,s.slot_id,sl.starts_wib,sl.ends_wib,
        DATE_FORMAT(d.event_date,'%Y-%m-%d') AS date FROM sessions s JOIN programme_slots sl ON s.slot_id=sl.id
        JOIN conference_days d ON d.id=sl.day_id WHERE d.id=?`,[day])
      locals.rows=sessions.filter(row=>row.day===day).map(row=>({...row,...slots.find(slot=>slot.id===row.id)}))
    }
    if (page==='programme') {
      const [assignments]=await pool.query(`SELECT link.session_id,link.speaker_id FROM session_speakers link
        LEFT JOIN removed_speakers removed ON removed.speaker_id=link.speaker_id
        WHERE removed.speaker_id IS NULL ORDER BY link.position_no`)
      locals.assignments=assignments
      locals.selectedSpeaker=profiles.find(row=>String(row.id)===req.query.speaker && row.registered && row.active)
    }
    if (page==='video') {
      const [production]=await pool.query('SELECT * FROM production_status')
      locals.production=production
      locals.finalCount=production.filter(row=>row.edited_at).length
    }
    if (page==='streams') {
      const [[stream]]=await pool.execute('SELECT youtube_id FROM streams WHERE day_id=?',[day])
      const [codes]=await pool.execute(`SELECT c.* FROM session_codes c JOIN sessions s ON s.id=c.session_id
        JOIN programme_slots sl ON s.slot_id=sl.id WHERE sl.day_id=?`,[day])
      locals.stream=stream
      locals.codes=codes
    }
    if (page==='announcements') {
      const [news]=await pool.query(`SELECT a.*,COUNT(mail.id) AS queued,SUM(mail.sent_at IS NOT NULL) AS sent,SUM(mail.sent_at IS NULL AND mail.attempts>=5) AS failed
        FROM announcements a LEFT JOIN announcement_mail mail ON a.id=mail.announcement_id
        GROUP BY a.id ORDER BY a.published_at DESC,a.id DESC LIMIT 100`)
      locals.news=news
      locals.mailEnabled=Boolean(settings.mail?.host && settings.mail?.from)
    }
    if (page==='participants'||page==='certificates') locals.people=await participants(pool,q.toLowerCase())
    if (['submissions','participants'].includes(page)) locals.accessChange=req.query.access
    if (page==='participants') locals.removedPeople=await participants(pool,q.toLowerCase(),true)
    if(page==='certificates'){
      locals.speakers=await speakerCandidates(pool)
      locals.issued=/^\d{1,2}$/.test(req.query.issued||'')?Number(req.query.issued):null
      locals.queued=req.query.queued==='1'
      locals.mailEnabled=Boolean(settings.mail?.host && settings.mail?.from)
      const [delivery]=await pool.query(`SELECT m.* FROM certificate_mail m
        JOIN (SELECT certificate_id,MAX(id) AS id FROM certificate_mail GROUP BY certificate_id) recent ON recent.id=m.id`)
      locals.delivery=new Map(delivery.map(item=>[item.certificate_id,item]))
    }
    if (page==='resources') Object.assign(locals,{library:await resources(pool),resourceVersion})
    screen(res,page,locals)
  })
  app.get('/admin/streams/:id/reveal',async(req,res)=>{
    if (!/^\d+$/.test(req.params.id)) return res.sendStatus(404)
    const [[row]]=await pool.execute('SELECT secret_box FROM session_codes WHERE session_id=?',[req.params.id])
    const code=row&&decryptCode(settings.secret,row.secret_box)
    if (!code) return res.sendStatus(404)
    res.json({code})
  })
}
module.exports = { committeeRoutes }
