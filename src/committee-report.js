const { attendanceDays,eligibility } = require('./certificates')
const statuses = [
  ['Approved','#22a06b'],['Published','#168354'],['Awaiting review','#0563ae'],
  ['Changes requested','#cf6917'],['Draft','#8a9ab8'],['Not started','#d4dfef']
]

async function participants(db,q = '',removed = false) {
  const [people] = await db.execute(`SELECT p.user_id,p.certificate_name AS name,u.email,p.institution,p.occupation,p.city,c.id AS certificate_id,c.issued_at,
      (SELECT COUNT(*) FROM plans WHERE user_id=u.id) AS picks
    FROM participant_profiles p JOIN users u ON u.id=p.user_id
    LEFT JOIN certificates c ON c.user_id=p.user_id AND c.kind='participant'
    LEFT JOIN removed_participants removal ON removal.user_id=u.id
    WHERE (removal.user_id IS NOT NULL)=? AND (?='' OR LOCATE(?,LOWER(CONCAT_WS(' ',p.certificate_name,u.email,p.institution,p.city)))>0)
    ORDER BY p.certificate_name,u.id`,[removed,q,q])
  if (removed) return people
  const days = await attendanceDays(db)
  const [[{ keynotes }]] = await db.query("SELECT COUNT(*) AS keynotes FROM sessions WHERE kind='keynote' AND slot_id IS NOT NULL")
  const progress = new Map()
  for (const day of days) {
    if (!progress.has(day.user_id)) progress.set(day.user_id,[])
    progress.get(day.user_id).push(day)
  }
  return people.map(person => {
    const { days:attendance,eligible } = eligibility(progress.get(person.user_id)||[])
    return { ...person, count:person.picks+keynotes, attendance, eligible }
  })
}

function csvCell(value) {
  let cell = String(value ?? '')
  if (/^\s*[=+\-@]|^[\t\r\n]/.test(cell)) cell = "'" + cell
  return '"' + cell.replaceAll('"','""') + '"'
}

function participantCsv(people) {
  const heading = ['Name','Email','Institution','Role','City','In plan','Day 1','Day 2','Day 3','Day 4','Certificate']
  return '\uFEFF' + [heading,...people.map(p=>[
    p.name,p.email,p.institution,p.occupation,p.city,p.count,...p.attendance.map(day=>day.count || 0),p.certificate_id?'Issued':p.eligible?'Eligible':'Pending'
  ])].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n'
}

async function overview(pool,sessions,profiles) {
  const [[totals]] = await pool.query(`SELECT
    (SELECT COUNT(*) FROM participant_profiles p WHERE NOT EXISTS
      (SELECT 1 FROM removed_participants r WHERE r.user_id=p.user_id)) AS registered,
    (SELECT COUNT(*) FROM plans) AS picks,
    (SELECT COUNT(*) FROM session_revisions WHERE action='submitted') AS versions`)
  const [data] = await pool.query(`SELECT stamp,SUM(reg) AS registrations,SUM(pick) AS picks FROM (
    SELECT DATE_FORMAT(DATE_ADD(registered_at,INTERVAL 7 HOUR),'%Y-%m-%d') AS stamp,1 AS reg,0 AS pick FROM participant_profiles
    UNION ALL SELECT DATE_FORMAT(DATE_ADD(added_at,INTERVAL 7 HOUR),'%Y-%m-%d'),0,1 FROM plans
  ) records GROUP BY stamp ORDER BY stamp`)
  const series = Array.from({length:14},(_,i)=>{
    const date = new Date(Date.now()+7*3600000-(13-i)*86400000).toISOString().slice(0,10)
    return { date, ...(data.find(row=>row.stamp===date) || {registrations:0,picks:0}) }
  })
  const max = Math.max(4,...series.map(row=>Math.max(Number(row.registrations),Number(row.picks)/10)))
  const points = series.map((row,i)=>({x:45+i*43,y:195-Number(row.registrations)/max*160,y2:195-Number(row.picks)/10/max*160,label:row.date.slice(5)}))
  const line = key => points.map((point,i)=>(i?'L':'M')+point.x+' '+point[key]).join(' ')
  let offset = 0
  const circles = statuses.map(([label,color])=>{
    const count = sessions.filter(row=>row.status===label).length
    const size = sessions.length ? count/sessions.length*377 : 0
    const part = {label,color,count,dash:size+' '+(377-size),offset:-offset}
    offset += size
    return part
  })
  const approved = circles[0].count+circles[1].count
  return { totals, points, area:line('y')+' L604 195 L45 195 Z', line:line('y'), picksLine:line('y2'), circles,
    max, approvedPercent:sessions.length ? Math.round(approved/sessions.length*100):0,
    recent:sessions.filter(row=>row.revision_id).sort((a,b)=>b.created_at-a.created_at).slice(0,6), rosterCount:profiles.length }
}
module.exports = { participants, participantCsv, overview, statuses }
