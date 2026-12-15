const { dailyAction, dailyView } = require('./daily')

async function dailyPage(pool, settings, uid, req, portal) {
  const flash = req.session.dailyNotice
  if (flash) delete req.session.dailyNotice
  return { portal, quizMode: req.query.game === 'quiz', daily: await dailyView(pool, settings, uid, flash) }
}

function dailyRoutes(app, pool, settings) {
  app.post('/daily/:action', async (req, res) => {
    const { action } = req.params
    if (!['check-in', 'sudoku', 'quiz'].includes(action)) return res.sendStatus(404)
    const user = res.locals.user
    const portal = req.body.portal
    if (!user || !['speaker', 'participant'].includes(portal) || !user[portal]) return res.sendStatus(403)
    if (portal === 'participant') {
      const [[profile]] = await pool.execute('SELECT user_id FROM participant_profiles WHERE user_id=?', [user.id])
      if (!profile) return res.sendStatus(403)
    }
    req.session.dailyNotice = await dailyAction(pool, settings, user.id, action, req.body)
    const fragment = action === 'quiz' ? '?game=quiz#daily-feedback' : '#daily-feedback'
    res.redirect(303, '/' + portal + '/daily' + fragment)
  })
}

module.exports = { dailyPage, dailyRoutes }
