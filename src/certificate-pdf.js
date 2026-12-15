const path = require('node:path')
const PDFDocument = require('pdfkit')
const QRCode = require('qrcode')
const { event,eventDates,kinds,issuedDate,verifyPath } = require('./certificates')

const assets = path.resolve(__dirname,'../public')
const navy = '#06112A'
const muted = '#475B7B'
const blue = '#0563AE'

function fitted(doc,text,x,y,width,maxSize,minSize,maxHeight,options = {}) {
  const format = { width, align:'center', ...options }
  let size = maxSize
  doc.fontSize(size)
  while (size>minSize && doc.heightOfString(text,format)>maxHeight) doc.fontSize(--size)
  doc.text(text,x,y,format)
}

function drawQr(doc,url,x,y,width) {
  const qr = QRCode.create(url,{errorCorrectionLevel:'M'})
  const step = width/(qr.modules.size+8)
  doc.rect(x,y,width,width).fill('#FFFFFF')
  doc.fillColor(navy)
  for(let row=0;row<qr.modules.size;row++){
    for(let col=0;col<qr.modules.size;col++){
      if(qr.modules.get(row,col)) doc.rect(x+(col+4)*step,y+(row+4)*step,step,step)
    }
  }
  doc.fill()
  doc.link(x,y,width,width,url)
}

function certificateBuffer(certificate) {
  return new Promise((resolve,reject)=>{
    const title = kinds[certificate.kind]
    const doc = new PDFDocument({ size:'A4',layout:'landscape',margin:0,info:{
      Title:title+' · '+event,Author:'PDSC 2027 Organising Committee',CreationDate:certificate.issued_at,ModDate:certificate.issued_at
    } })
    const chunks = []
    doc.on('data',chunk=>chunks.push(chunk))
    doc.on('end',()=>resolve(Buffer.concat(chunks)))
    doc.on('error',reject)
    const font = file=>path.join(assets,'fonts',file)
    doc.registerFont('Inter',font('inter-certificate.ttf'))
    doc.registerFont('Jakarta',font('plus-jakarta-certificate.ttf'))
    const {width,height}=doc.page
    const accent = certificate.kind==='speaker'?'#956619':blue
    const url = certificate.verify_origin+verifyPath(certificate)
    doc.rect(0,0,width,height).fill('#F4F7FC')
    doc.roundedRect(24,24,width-48,height-48,19).fillAndStroke('#FFFFFF','#D5DEEC')
    doc.lineWidth(1.8).roundedRect(37,37,width-74,height-74,14).stroke(accent)
    doc.rect(width/2-46,37,92,3).fill(accent)
    doc.image(path.join(assets,'logo','pdsc-h-colorT.png'),width/2-139,66,{width:278})
    doc.font('Jakarta').fillColor(accent).fontSize(17).text(title.toUpperCase(),65,153,{width:width-130,align:'center',characterSpacing:2})
    doc.font('Inter').fillColor(muted).fontSize(14).text('This certificate is presented to',65,189,{width:width-130,align:'center'})
    doc.font('Jakarta').fillColor(navy)
    fitted(doc,certificate.recipient_name,77,216,width-154,38,18,96)
    const recipientBottom = doc.y
    const bodyY = Math.max(285,recipientBottom+11)
    const achievement = certificate.kind==='speaker' ? 'for contributing as a speaker at the' :
      'for confirming attendance at '+certificate.attended_total+' sessions of the'
    doc.font('Inter').fillColor(muted).fontSize(14).text(achievement,70,bodyY,{width:width-140,align:'center'})
    doc.font('Jakarta').fillColor(navy).fontSize(17).text(event,70,bodyY+22,{width:width-140,align:'center'})
    doc.font('Inter').fillColor(muted).fontSize(13).text(eventDates,70,bodyY+46,{width:width-140,align:'center'})
    const signatories = [certificate.signatory_one,certificate.signatory_two].filter(Boolean)
    for(const [i,name] of signatories.entries()){
      const center = signatories.length===1 ? width/2 : width/2+ (i===0 ? -156 : 156)
      doc.lineWidth(.7).moveTo(center-126,407).lineTo(center+126,407).stroke('#A6B5CD')
      doc.font('Inter').fillColor(navy)
      fitted(doc,name,center-126,418,252,12,9,42)
    }
    doc.lineWidth(.75).moveTo(76,474).lineTo(width-76,474).stroke('#D5DEEC')
    doc.font('Jakarta').fillColor(navy).fontSize(11).text('VERIFY THIS CERTIFICATE',78,488)
    doc.font('Inter').fillColor(muted).fontSize(10).text('Issued '+issuedDate(certificate.issued_at),78,507)
    doc.font('Inter').fillColor(accent).fontSize(10).text(certificate.verify_code.toUpperCase(),78,524,{link:url,underline:true})
    doc.font('Inter').fillColor(muted).fontSize(9).text(new URL(certificate.verify_origin).host+'/verify',398,514,{width:246,align:'right',link:url})
    drawQr(doc,url,width-178,475,79)
    doc.end()
  })
}

async function downloadCertificate(res,certificate) {
  const pdf = await certificateBuffer(certificate)
  res.attachment('PDSC-2027-'+certificate.kind+'-certificate.pdf').type('application/pdf').send(pdf)
}
module.exports = { certificateBuffer,downloadCertificate }
