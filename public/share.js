function toneImage(img, zoom, filter, x = 0.5, y = 0.3846154, preview) {
    const c = preview || document.createElement('canvas');
    if (!preview) c.width = c.height = 600;
    const S = c.width, g = c.getContext('2d', { willReadFrequently: true });
    const side = Math.max(1, Math.floor(Math.min(img.naturalWidth, img.naturalHeight) / zoom));
    const sx = Math.floor((img.naturalWidth - side) * x), sy = Math.floor((img.naturalHeight - side) * y);
    g.fillStyle = '#0a1f4a'; g.fillRect(0, 0, S, S);
    g.drawImage(img, sx, sy, side, side, 0, 0, S, S);
    if (filter === 'none') return preview ? undefined : c.toDataURL('image/jpeg', 0.9);
    const d = g.getImageData(0, 0, S, S), p = d.data, A = [14, 42, 92], B = [74, 150, 232], C = [242, 248, 255], k = filter === 'duo' ? 0.5 : filter === 'none' ? 0 : 0.22;
    for (let i = 0; i < p.length; i += 4) {
      const t = (0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]) / 255; let m;
      if (t < 0.55) { const u = t / 0.55; m = [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u]; }
      else { const u = (t - 0.55) / 0.45; m = [B[0] + (C[0] - B[0]) * u, B[1] + (C[1] - B[1]) * u, B[2] + (C[2] - B[2]) * u]; }
      p[i] = p[i] * (1 - k) + m[0] * k; p[i + 1] = p[i + 1] * (1 - k) + m[1] * k; p[i + 2] = p[i + 2] * (1 - k) + m[2] * k;
    }
    g.putImageData(d, 0, 0); return preview ? undefined : c.toDataURL('image/jpeg', 0.9);
  }


function drawShareBrand(g, width, top, school, symbol) {
  g.save();
  g.font = '800 36px "Plus Jakarta Sans", sans-serif';
  const wordmark = 'Pribadi Depok', textWidth = g.measureText(wordmark).width;
  const schoolWidth = 276, symbolWidth = 77, dividerSpace = 64, wordmarkSpace = 17;
  const total = schoolWidth + dividerSpace + symbolWidth + wordmarkSpace + textWidth;
  const left = (width - total) / 2;
  const iconLeft = left + schoolWidth + dividerSpace, textLeft = iconLeft + symbolWidth + wordmarkSpace;
  if (school) {
    const schoolHeight = schoolWidth * school.height / school.width;
    g.drawImage(school, left, top + (88 - schoolHeight) / 2, schoolWidth, schoolHeight);
  }
  if (symbol) {
    const symbolHeight = symbolWidth * symbol.height / symbol.width;
    g.drawImage(symbol, iconLeft, top + (88 - symbolHeight) / 2, symbolWidth, symbolHeight);
  }
  g.save();
  g.translate(left + schoolWidth + dividerSpace / 2, top + 44);
  g.scale(.6, 1);
  g.fillStyle = '#9fb3ce';
  g.font = '400 48px Inter, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('|', 0, 0);
  g.restore();
  g.fillStyle = '#fff';
  g.fillText(wordmark, textLeft, top + 29);
  g.fillStyle = '#a9cbf5';
  g.font = '600 16px Inter, sans-serif';
  g.fillText('SCHOOL CONFERENCE', textLeft, top + 53);
  g.fillStyle = '#f0d488';
  g.font = '500 25px Inter, sans-serif';
  g.fillText('2027', textLeft, top + 81);
  g.restore();
}

function drawShare(o, done) {
    const story = o.fmt === 'story', W = 1080, H = story ? 1920 : 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
    const fit = (txt, max, size, weight) => { let s = size; do { g.font = weight + ' ' + s + 'px "Plus Jakarta Sans", sans-serif'; s -= 2; } while (g.measureText(txt).width > max && s > 18); };
    const bg = g.createLinearGradient(0, 0, W * 0.6, H); bg.addColorStop(0, '#06112A'); bg.addColorStop(0.55, o.accent === 'gold' ? '#0A2A66' : '#0A3F8F'); bg.addColorStop(1, o.accent === 'gold' ? '#1E3F7A' : '#2F8CFF'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 320; i++) { g.fillStyle = 'rgba(159,208,255,' + (Math.random() * 0.55 + 0.1) + ')'; g.beginPath(); g.arc(Math.random() * W, Math.random() * H, Math.random() * 2.4 + 0.6, 0, 6.3); g.fill(); }
    const gold = o.accent === 'gold', ACC = gold ? '#E2BE6A' : '#9FD0FF', cw = story ? 700 : 560, cx = (W - cw) / 2, cy = story ? 400 : 230, strip = 150;
    const after = (school, symbol, photo) => {
      drawShareBrand(g, W, story ? 140 : 62, school, symbol);
      g.save(); rr(cx, cy, cw, cw + strip, 40); g.clip();
      const pg = g.createLinearGradient(cx, cy, cx + cw, cy + cw); pg.addColorStop(0, '#0563AE'); pg.addColorStop(1, '#16407F'); g.fillStyle = pg; g.fillRect(cx, cy, cw, cw);
      if (photo) g.drawImage(photo, cx, cy, cw, cw); else { g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.font = '800 220px "Plus Jakarta Sans", sans-serif'; g.fillText(o.initials || '', W / 2, cy + cw / 2 + 78); }
      g.fillStyle = '#0A1F4A'; g.fillRect(cx, cy + cw, cw, strip); g.restore();
      rr(cx, cy, cw, cw + strip, 40); g.strokeStyle = ACC; g.lineWidth = 6; g.stroke();
      g.fillStyle = '#C8102E'; g.beginPath(); g.arc(cx + cw - 18, cy + 18, 24, 0, 6.3); g.fill(); g.strokeStyle = '#06112A'; g.lineWidth = 6; g.stroke();
      g.textAlign = 'center'; g.fillStyle = ACC; g.font = '700 26px Inter, sans-serif'; g.fillText(o.role, W / 2, cy + cw + 52);
      g.fillStyle = '#FFFFFF'; fit(o.name, cw - 60, 42, '800'); g.fillText(o.name, W / 2, cy + cw + 108, cw - 60);
      let y = cy + cw + strip + (story ? 90 : 62);
      g.font = '800 30px "Plus Jakarta Sans", sans-serif'; const lw2 = g.measureText(o.label).width + 70;
      if (gold) { const gg = g.createLinearGradient((W - lw2) / 2, 0, (W + lw2) / 2, 0); gg.addColorStop(0, '#F0D488'); gg.addColorStop(1, '#B8892B'); g.fillStyle = gg; } else g.fillStyle = '#2F8CFF';
      rr((W - lw2) / 2, y - 42, lw2, 60, 30); g.fill();
      g.fillStyle = gold ? '#06112A' : '#FFFFFF'; g.fillText(o.label, W / 2, y - 2);
      y += story ? 100 : 72; g.fillStyle = '#FFFFFF'; g.font = '800 ' + (story ? 50 : 44) + 'px "Plus Jakarta Sans", sans-serif'; g.fillText('Pribadi Depok School Conference 2027', W / 2, y);
      y += story ? 66 : 56; g.fillStyle = '#DCEBFF'; g.font = '500 32px Inter, sans-serif'; g.fillText('1–4 February 2027 · Online', W / 2, y);
      if (story) { g.fillStyle = '#A9CBF5'; g.font = '600 34px "Plus Jakarta Sans", sans-serif'; g.fillText("We Don't Just Teach, We Inspire!", W / 2, H - 250); }
      { const col = gold ? '#F0D488' : '#FFFFFF', yy = H - (story ? 160 : 84); g.fillStyle = col; g.font = '800 34px "Plus Jakarta Sans", sans-serif';
      const t1 = '#PDSC2027   ·   ', t2 = 'sekolahpribadi', w1 = g.measureText(t1).width, w2 = g.measureText(t2).width, ic = 34, gap = 12, tot = w1 + ic + gap + w2; let x = W / 2 - tot / 2;
      g.textAlign = 'left'; g.fillText(t1, x, yy); x += w1; const iy = yy - ic + 6; g.strokeStyle = col; g.lineWidth = 3.4;
      rr(x + 1.5, iy + 1.5, ic - 3, ic - 3, 9); g.stroke(); g.beginPath(); g.arc(x + ic / 2, iy + ic / 2, ic * 0.22, 0, 6.283); g.stroke(); g.beginPath(); g.arc(x + ic * 0.76, iy + ic * 0.24, 2.6, 0, 6.283); g.fill();
      g.fillText(t2, x + ic + gap, yy); g.textAlign = 'center'; }
      g.fillStyle = '#DCEBFF'; g.font = '600 30px Inter, sans-serif'; g.fillText('conference.pribadidepok.sch.id', W / 2, H - (story ? 108 : 38));
      done(c.toDataURL('image/png'));
    };
    const load = async src => {
      if (!src) return null;
      const image = new Image();
      image.src = src;
      try { await image.decode(); return image; } catch { return null; }
    };
    Promise.all([load(o.school),load(o.symbol),load(o.photo)]).then(([school,symbol,photo]) => after(school,symbol,photo));
  }

function sharing() {
  const panel = one('.share-layout')
  const placeholder = panel.querySelector('.card-placeholder')
  const output = one('.card-output')
  const download = one('.download')
  const generate = one('.generate')
  const editor = panel.querySelector('.share-photo-editor')
  const frame = editor.querySelector('[data-crop-frame]')
  const preview = frame.querySelector('.photo-preview')
  const zoom = editor.querySelector('[data-share-zoom]')
  let fmt = 'story'
  let image, pending, previewFrame
  let x = 0.5, y = 0.3846154
  let uploadVersion = 0
  const speaker = panel.dataset.speaker === 'true'
  let revision = 0
  function reset() {
    revision++
    download.hidden = output.hidden = true
    placeholder.hidden = false
    generate.disabled = Boolean(pending)
    generate.textContent = 'Create my card'
  }
  function drawPreview() {
    reset()
    if (previewFrame) return
    previewFrame = requestAnimationFrame(() => {
      previewFrame = 0
      if (panel.isConnected && image) toneImage(image, Number(zoom.value), 'soft', x, y, preview)
    })
  }
  function position(newX, newY) {
    x = newX
    y = newY
    drawPreview()
  }
  bindPortraitPosition(frame, () => image && { image, zoom: Number(zoom.value), x, y }, position)
  zoom.addEventListener('input', drawPreview)
  editor.querySelector('[data-share-center]').addEventListener('click', () => position(0.5, 0.5))
  for (const format of all('[data-format]')) format.onclick = () => {
    fmt = format.dataset.format
    for (const button of all('[data-format]')) button.setAttribute('aria-pressed', String(button === format))
    panel.classList.toggle('feed', fmt === 'feed')
    reset()
  }
  one('.photo-input').onchange = async event => {
    const file = event.target.files[0]
    if (!file) return
    const version = ++uploadVersion
    pending = false
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5*1024*1024) {
      event.target.value = ''
      generate.disabled = false
      return notify('Choose a JPEG, PNG or WebP photo up to 5 MB.')
    }
    pending = true
    reset()
    const url = URL.createObjectURL(file)
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      if (version !== uploadVersion || !panel.isConnected) return
      image = img
      zoom.value = 1
      editor.hidden = false
      position(0.5, 0.3846154)
    } catch {
      if (version === uploadVersion && panel.isConnected) {
        event.target.value = ''
        notify('This image could not be opened.')
      }
    } finally {
      URL.revokeObjectURL(url)
      if (version === uploadVersion) {
        pending = false
        generate.disabled = false
      }
    }
  }
  generate.onclick = async () => {
    const current = revision
    generate.disabled = true
    generate.textContent = 'Creating…'
    await document.fonts.ready
    if (!panel.isConnected || current !== revision) return
    const photo = image ? toneImage(image, Number(zoom.value), 'soft', x, y) : panel.dataset.photo || ''
    drawShare({ fmt, photo, school:panel.querySelector('.brand-school').src, symbol:panel.querySelector('.brand-symbol').src,
      name: panel.dataset.name, initials: panel.dataset.initials,
      role: speaker ? 'PDSC 2027 · SPEAKER' : 'PDSC 2027 · PARTICIPANT',
      label: speaker ? "I'M SPEAKING AT" : "I'M ATTENDING", accent: speaker ? "gold" : undefined }, url => {
      if (!panel.isConnected || current !== revision) return
      download.download = (speaker ? 'PDSC2027-speaking-' : 'PDSC2027-attending-') + fmt + '.png'
      download.href = output.src = url
      output.hidden = download.hidden = false
      placeholder.hidden = true
      generate.disabled = false
      generate.textContent = 'Create again'
    })
  }
  one('.copy').onclick = async event => {
    const caption = one('.caption')
    const button = event.currentTarget
    try {
      await navigator.clipboard.writeText(caption.value)
      button.textContent = 'Copied ✓'
      setTimeout(() => { button.textContent = 'Copy caption' }, 2000)
    } catch { caption.select(); notify('The caption is selected. Use Copy to save it.') }
  }
}
