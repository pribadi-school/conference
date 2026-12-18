const { transaction } = require('./db')
const { audit } = require('./accounts')
const { EditError, words } = require('./speaker-content')
const { speakerRole } = require('./speaker-roster')

const records = {
  profile: { subject: 'speakers', parent: 'speaker_id', revision: 'speaker_revisions', review: 'speaker_reviews',
    mapping: 'published_speaker_revisions', snapshot: 'published_speakers',
    fields: [['display_name','Name'],['speaker_role','Role'],['bio','Bio'],['photo_key','Photo']] },
  session: { subject: 'sessions', parent: 'session_id', revision: 'session_revisions', review: 'session_reviews',
    mapping: 'published_session_revisions', snapshot: 'published_sessions',
    fields: [['title','Title'],['topic','Topic'],['language_code','Language'],['abstract_text','Abstract'],
      ['slides_link','Slides'],['keywords','Keywords'],['refs','References'],['related','Related sessions']] }
}

function record(kind) {
  if (!Object.hasOwn(records, kind)) throw new EditError('Review not found.',404)
  return records[kind]
}

function reviewScope(kind, item) {
  const r = record(kind)
  return kind === 'session' && item.topic_speaker_id ? { ...r, subject: 'speakers', parent: 'topic_speaker_id' } : r
}

async function revision(db, kind, id) {
  const r = record(kind)
  const [[item]] = await db.execute(`SELECT rev.*,u.display_name AS author,review.id AS review_id, review.decision,review.comment,
      pub.revision_id AS published_revision
    FROM ${r.revision} rev JOIN users u ON u.id=rev.author_id
    LEFT JOIN ${r.review} review ON review.id=(SELECT MAX(rv.id) FROM ${r.review} rv WHERE rv.revision_id=rev.id)
    LEFT JOIN ${r.mapping} pub ON pub.${r.parent}=rev.${r.parent}
    WHERE rev.id=?`,[id])
  return item
}

function reviewText(key, value) {
  if (key === 'photo_key') return value ? 'Photo attached' : 'Initials'
  if (key === 'refs') return (value || []).map(ref => ref.type + ' · ' + ref.text).join('\n')
  if (Array.isArray(value)) return value.join(', ')
  return value || ''
}

async function reviewPage(pool, kind, id) {
  const item = await revision(pool,kind,id)
  if (!item) throw new EditError('Review not found.',404)
  const r = reviewScope(kind,item)
  const subjectId = item[r.parent]
  const [history] = await pool.execute(`SELECT r.id,r.created_at,u.display_name AS author
    FROM ${r.revision} r JOIN users u ON r.author_id=u.id
    WHERE r.${r.parent}=? ORDER BY r.id DESC LIMIT 30`,[subjectId])
  const [[previous]] = await pool.execute(`SELECT * FROM ${r.revision} WHERE ${r.parent}=? AND id<? ORDER BY id DESC LIMIT 1`,[subjectId,id])
  const [[active]] = await pool.execute(`SELECT MAX(id) AS current FROM ${r.revision} WHERE ${r.parent}=?
    ${kind === 'session' ? "AND action='submitted'" : ''}`,[subjectId])
  return {
    item, history, kind, previousId:previous?.id, priorPhoto:previous?.photo_key, reviewable: active.current === item.id,
    fields: r.fields.map(([key,label]) => ({ key,label, current:reviewText(key,item[key]),
      previous:reviewText(key,previous?.[key]), changed:previous && JSON.stringify(item[key]) !== JSON.stringify(previous[key]) }))
  }
}

async function changeReview(pool, actor, kind, id, action, body) {
  const base = record(kind)
  if (!['approve','request-changes','publish','unpublish'].includes(action)) throw new EditError('Unknown review action.',404)
  const comment = typeof body.comment === 'string' ? body.comment.trim() : ''
  if (comment.length > 1800 || (action === 'request-changes' && !comment)) {
    throw new EditError('Add a comment for the speaker when requesting changes.')
  }
  return transaction(pool,async db => {
    const [[lookup]] = await db.execute(`SELECT ${base.parent}${kind === 'session' ? ',topic_speaker_id' : ''} FROM ${base.revision} WHERE id=?`,[id])
    if (!lookup) throw new EditError('Review not found.',404)
    const r = reviewScope(kind,lookup)
    const subjectId = lookup[r.parent]
    await db.execute(`SELECT id FROM ${r.subject} WHERE id=? FOR UPDATE`,[subjectId])
    const item = await revision(db,kind,id)
    if (lookup.topic_speaker_id) {
      const [[owner]] = await db.execute('SELECT topic_speaker_id FROM session_revisions WHERE id=? FOR UPDATE',[id])
      if (owner.topic_speaker_id !== subjectId) throw new EditError('This topic has been scheduled. Reload and try again.',409)
      if (action === 'publish' || action === 'unpublish') throw new EditError('Assign this topic to a session before publishing.',409)
    }
    const [[latestReview]] = await db.execute(`SELECT id,decision FROM ${r.review} WHERE revision_id=? ORDER BY id DESC LIMIT 1 FOR UPDATE`,[id])
    const [[current]] = await db.execute(`SELECT id FROM ${r.revision} WHERE ${r.parent}=?
      ${kind === 'session' ? "AND action='submitted'" : ''} ORDER BY id DESC LIMIT 1 FOR UPDATE`,[subjectId])
    const [[published]] = lookup.topic_speaker_id ? [[]] :
      await db.execute(`SELECT revision_id FROM ${r.mapping} WHERE ${r.parent}=? FOR UPDATE`,[subjectId])
    if (String(latestReview?.id || 0) !== body.review || String(published?.revision_id || 0) !== body.publication) {
      throw new EditError('The review or publication status changed. Reload and try again.',409)
    }
    if (action === 'approve' || action === 'request-changes') {
      if (current?.id !== id) throw new EditError('A newer revision is ready for review. Open the latest version.',409)
      if (action === 'approve' && kind === 'profile' && (!item.display_name || !item.speaker_role || words(item.bio) < 80 || words(item.bio) > 150)) {
        throw new EditError('Approval requires a name, role and an 80–150-word bio.')
      }
      await db.execute(`INSERT INTO ${r.review} (revision_id,reviewer_id,decision,comment) VALUES (?,?,?,?)`,[
        id,actor,action === 'approve' ? 'approved' : 'changes_requested',comment])
    } else if (action === 'unpublish') {
      if (published?.revision_id !== id) throw new EditError('This revision is not the current public version.',409)
      await db.execute(`DELETE FROM ${r.snapshot} WHERE ${r.parent}=?`,[subjectId])
    } else {
      if (latestReview?.decision !== 'approved' || (kind === 'session' && item.action !== 'submitted')) {
        throw new EditError('Approve this revision before publishing.',409)
      }
      if (published?.revision_id > id) throw new EditError('A newer revision is already public.',409)
      if (kind === 'profile') {
        const values = [item.display_name,item.speaker_role,item.bio,item.photo_key]
        await db.execute(`INSERT INTO published_speakers(speaker_id,display_name,speaker_role,bio,photo_key)
          VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE display_name=?,speaker_role=?,bio=?,photo_key=?,published_at=CURRENT_TIMESTAMP`,
        [subjectId,...values,...values])
      } else {
        const values = [item.title,item.abstract_text,item.language_code]
        await db.execute(`INSERT INTO published_sessions(session_id,title,abstract_text,language_code)
          VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE title=?,abstract_text=?,language_code=?,published_at=CURRENT_TIMESTAMP`,
        [subjectId,...values,...values])
      }
      await db.execute(`INSERT INTO ${r.mapping} (${r.parent},revision_id) VALUES (?,?)
        ON DUPLICATE KEY UPDATE revision_id=?`,[subjectId,id,id])
    }
    await audit(db,actor,'committee.'+kind+'.'+action)
  })
}

function status(row) {
  if (!row.revision_id) return 'Not started'
  if (row.published_revision === row.revision_id) return 'Published'
  if (row.action === 'draft') return 'Draft'
  return {approved:'Approved',changes_requested:'Changes requested'}[row.decision] || (row.action ? 'Awaiting review' : 'Saved')
}

async function submissions(pool) {
  const [profiles] = await pool.query(`SELECT sp.id,sp.display_name AS roster_name,al.email,al.active,
    rev.id AS revision_id,rev.display_name,rev.created_at,rev.bio,rev.speaker_role,rv.decision,pub.revision_id AS published_revision,
    removed.speaker_id IS NOT NULL AS removed,
    EXISTS (SELECT 1 FROM users u JOIN user_roles ur ON ur.user_id=u.id AND ur.role='speaker' WHERE u.email=al.email) AS registered,
    EXISTS (SELECT 1 FROM session_speakers ss JOIN sessions s ON s.id=ss.session_id
      WHERE ss.speaker_id=sp.id AND s.kind='keynote') AS is_keynote
    FROM speakers sp LEFT JOIN speaker_allowlist al ON al.speaker_id=sp.id
    LEFT JOIN removed_speakers removed ON removed.speaker_id=sp.id
    LEFT JOIN speaker_revisions rev ON rev.id=(SELECT MAX(sr.id) FROM speaker_revisions sr WHERE sr.speaker_id=sp.id)
    LEFT JOIN speaker_reviews rv ON rv.id=(SELECT MAX(r.id) FROM speaker_reviews r WHERE r.revision_id=rev.id)
    LEFT JOIN published_speaker_revisions pub ON pub.speaker_id=sp.id ORDER BY registered DESC,rev.created_at DESC,sp.display_name`)
  const [sessions] = await pool.query(`SELECT s.id,s.kind,s.title AS scheduled_title,slot.day_id AS day,
    CONCAT(TIME_FORMAT(slot.starts_wib,'%H.%i'),'–',TIME_FORMAT(slot.ends_wib,'%H.%i')) AS time,
    rev.id AS revision_id,rev.action,rev.title,rev.created_at,rv.decision,
    submission.id AS submitted_id,pub.revision_id AS published_revision,
    (SELECT GROUP_CONCAT(sp.display_name ORDER BY link.position_no SEPARATOR ' & ')
      FROM session_speakers link JOIN speakers sp ON sp.id=link.speaker_id
      LEFT JOIN removed_speakers removed ON removed.speaker_id=sp.id
      WHERE link.session_id=s.id AND removed.speaker_id IS NULL) AS names
    FROM sessions s LEFT JOIN programme_slots slot ON slot.id=s.slot_id
    LEFT JOIN session_revisions rev ON rev.id=(SELECT MAX(r.id) FROM session_revisions r WHERE r.session_id=s.id)
    LEFT JOIN session_revisions submission ON submission.id=(SELECT MAX(r.id) FROM session_revisions r WHERE r.session_id=s.id AND r.action='submitted')
    LEFT JOIN session_reviews rv ON rv.id=(SELECT MAX(r.id) FROM session_reviews r WHERE r.revision_id=rev.id)
    LEFT JOIN published_session_revisions pub ON pub.session_id=s.id
    ORDER BY slot.day_id,slot.starts_wib,s.id`)
  const [topics] = await pool.query(`SELECT sp.id,COALESCE(profile.display_name,sp.display_name) AS names,
    rev.id AS revision_id,rev.action,rev.title,rev.topic,rev.created_at,rv.decision,submission.id AS submitted_id
    FROM speakers sp JOIN session_revisions rev
      ON rev.id=(SELECT MAX(r.id) FROM session_revisions r WHERE r.topic_speaker_id=sp.id)
    LEFT JOIN speaker_revisions profile ON profile.id=(SELECT MAX(r.id) FROM speaker_revisions r WHERE r.speaker_id=sp.id)
    LEFT JOIN session_revisions submission ON submission.id=(SELECT MAX(r.id) FROM session_revisions r
      WHERE r.topic_speaker_id=sp.id AND r.action='submitted')
    LEFT JOIN session_reviews rv ON rv.id=(SELECT MAX(r.id) FROM session_reviews r WHERE r.revision_id=rev.id)
    WHERE NOT EXISTS (SELECT 1 FROM removed_speakers removed WHERE removed.speaker_id=sp.id)
    ORDER BY rev.created_at DESC,rev.id DESC`)
  let number = 0
  return {
    profiles:profiles.filter(row=>!row.removed).map(row => ({...row,status:status(row),role:speakerRole(row.speaker_role,row.is_keynote)})),
    removedSpeakers:profiles.filter(row=>row.removed),
    sessions:sessions.map(row => ({...row,status:status(row),label:row.kind === 'keynote' ? 'Keynote' : 'Session '+(++number)})),
    topics:topics.map(row => ({...row,status:status(row)}))
  }
}

module.exports = { submissions, reviewPage, changeReview, revision }
