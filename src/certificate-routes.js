const { event,eventDates,kinds,issuedDate } = require('./certificates')

function publicVerification(app,pool) {
  function render(res, item, invalid=false, input='') {
    res.set('X-Robots-Tag','noindex, nofollow, noarchive')
    res.render('verify',{ item,invalid,input,event,eventDates,kinds,issuedDate })
  }
  const normalized = code => typeof code==='string' && /^[a-f0-9]{32}$/i.test(code.trim()) ? code.trim().toLowerCase() : ''
  app.get('/verify',(req,res)=>{
    if (req.query.code===undefined) return render(res,null)
    const code=normalized(req.query.code)
    if (!code) return render(res.status(404),null,true)
    res.redirect(303,'/verify/'+code)
  })
  app.get('/verify/:code',async(req,res)=>{
    const code=normalized(req.params.code)
    if (!code) return render(res.status(404),null,true)
    const [[item]]=await pool.execute(`SELECT kind,recipient_name,issued_at FROM certificates WHERE verify_code=?`,[code])
    if (!item) return render(res.status(404),null,true,code)
    render(res,item,false,code)
  })
}
module.exports = { publicVerification }
