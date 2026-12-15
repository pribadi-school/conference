function suggestTitles(st) {
      const raw = (st.tOrig && st.tSug.length ? st.tOrig : st.title).trim(); if (!raw) { return { tSug: [], tMsg: 'Write your own title first, then ask for suggestions.' } }
      const core = raw.replace(/[.!?]+$/, ''), low = core.charAt(0).toLowerCase() + core.slice(1), id = /indonesia/i.test(st.lang || '') && !/mixed|english/i.test(st.lang || '');
      const P = id ? ['Coba besok pagi: ' + core, 'Dari ide jadi aksi: ' + core, core + ': yang benar-benar berhasil di kelas saya', 'Perubahan kecil, dampak besar: ' + core, 'Belajar dari siswa: ' + core, '3 langkah sederhana: ' + core, 'Mengapa ' + low + ' berhasil (dan cara memulainya)', core + ' dalam 25 menit']
        : ['Try this tomorrow: ' + core, 'From idea to impact: ' + core, core + ': what really worked in my classroom', 'Small change, big difference: ' + core, 'What my students taught me about ' + low, '3 simple moves for ' + low, 'Why ' + low + ' works (and how to start)', 'Beyond the textbook: ' + core, core + ' — a 25-minute, ready-to-use guide'];
      const pick = P.sort(() => Math.random() - 0.5).slice(0, 4);
      return { tSug: pick, tOrig: raw, tMsg: '' }
}
function generateAbstract(st) {
      const v = (k) => (st[k] || '').trim().replace(/[.]+$/, ''), what = v('abWhat'), why = v('abWhy'), res = v('abRes'), tr = v('abTry');
      if (!what) { return { abMsg: 'Start with what you did in your classroom.' } }
      const id = /indonesia/i.test(st.lang || '') && !/mixed|english/i.test(st.lang || ''), pick = (a) => a[Math.floor(Math.random() * a.length)], S = [];
      if (!id) {
        S.push(pick(['In this 25-minute session, I share how I ' + what + '.', 'This session tells the story of how I ' + what + ' in my own classroom.', 'What happens when a teacher decides to ' + what + '? This session shows you.']));
        if (why) S.push(pick(['It started because ' + why + '.', 'I tried it because ' + why + '.', 'The reason was simple: ' + why + '.']));
        if (res) S.push(pick(['The result: ' + res + '.', 'Within a few weeks, ' + res + '.', 'What changed most was this: ' + res + '.']));
        S.push(pick(['You will see the real steps, the materials I used and the mistakes I made along the way.', 'I will walk you through each step, with real examples from my students.', 'Expect honest stories, simple tools and examples you can see.']));
        if (tr) S.push(pick(['You will leave with ' + tr + '.', 'By the end, you can ' + tr + '.', 'Take away ' + tr + ' — ready for your next lesson.']));
        const pads = ['No special equipment or big budget is needed.', 'It works across subjects and grade levels with small changes.', 'There will be time to think about how it fits your own class.', 'Everything shown is something any teacher can try the very next day.'];
        let ab = S.join(' '); for (const pd of pads.sort(() => Math.random() - 0.5)) { if (ab.split(/\s+/).length >= 80) break; ab += ' ' + pd; }
        return { abOut: ab.split(/\s+/).slice(0, 130).join(' '), abMsg: '' }
      }
      S.push(pick(['Dalam sesi 25 menit ini, saya berbagi bagaimana saya ' + what + '.', 'Sesi ini menceritakan bagaimana saya ' + what + ' di kelas saya sendiri.']));
      if (why) S.push(pick(['Semuanya berawal karena ' + why + '.', 'Saya mencobanya karena ' + why + '.']));
      if (res) S.push(pick(['Hasilnya, ' + res + '.', 'Dalam beberapa minggu, ' + res + '.']));
      S.push(pick(['Bapak dan Ibu akan melihat langkah nyata, bahan yang saya gunakan, dan kesalahan yang saya alami.', 'Saya akan menunjukkan setiap langkah dengan contoh nyata dari siswa saya.']));
      if (tr) S.push(pick(['Bapak dan Ibu akan pulang dengan ' + tr + '.', 'Di akhir sesi, Bapak dan Ibu dapat ' + tr + '.']));
      const pads = ['Tidak perlu peralatan khusus atau biaya besar.', 'Cara ini bisa disesuaikan untuk berbagai mapel dan jenjang.', 'Akan ada waktu untuk memikirkan penerapannya di kelas Bapak dan Ibu.', 'Semua yang ditunjukkan bisa langsung dicoba esok hari.'];
      let ab = S.join(' '); for (const pd of pads.sort(() => Math.random() - 0.5)) { if (ab.split(/\s+/).length >= 80) break; ab += ' ' + pd; }
      return { abOut: ab.split(/\s+/).slice(0, 130).join(' '), abMsg: '' }
}
function generateBio(st) {
      const id = st.bgLang === 'id', v = (k, d) => (st[k] || '').trim() || d;
      const full = v('bgName', 'Speaker'), first = full.split(/[\s,]+/)[0], role = v('bgRole', id ? 'guru' : 'teacher'), lvl = v('bgLevel', ''), yrs = v('bgYears', ''), focus = v('bgFocus', id ? 'membuat siswa aktif belajar' : 'getting every student actively learning'),
        topic = v('bgTopic', id ? 'praktik kelas sederhana yang berdampak' : 'a simple classroom practice that works'), win = v('bgWin', ''), bel = v('bgBelief', ''), hum = v('bgHuman', '');
      const pick = (a) => a[Math.floor(Math.random() * a.length)], T = st.bgTone;
      const at = lvl ? (id ? ' untuk ' + lvl : ' for ' + lvl) : '';
      let S = [];
      if (!id) {
        S.push(pick(T === 'formal' ? [full + ' is ' + (/^[aeiou]/i.test(role) ? 'an ' : 'a ') + role + at + ' at Sekolah Pribadi Depok' + (yrs ? ', with ' + yrs + ' years of classroom experience.' : '.'), full + ' serves as ' + role + at + ' at Sekolah Pribadi Depok' + (yrs ? ' and has taught for ' + yrs + ' years.' : '.')]
          : T === 'warm' ? [full + ' teaches as ' + (/^[aeiou]/i.test(role) ? 'an ' : 'a ') + role + at + ' at Sekolah Pribadi Depok' + (yrs ? ', where ' + yrs + ' years in the classroom have taught her that small changes matter most.' : ', where every lesson is a chance to try something new.'), 'For ' + (yrs || 'several') + ' years, ' + full + ' has been ' + (/^[aeiou]/i.test(role) ? 'an ' : 'a ') + role + at + ' at Sekolah Pribadi Depok, and she still looks forward to Monday mornings.']
          : [full + ' believes a classroom can change a life — and as ' + role + at + ' at Sekolah Pribadi Depok' + (yrs ? ', she has spent ' + yrs + ' years proving it.' : ', she proves it every day.'), 'Every day, ' + full + ' walks into her classroom at Sekolah Pribadi Depok as ' + role + at + ' with one question: how can today be better than yesterday?']));
        S.push(pick(['Her work centres on ' + focus + '.', first + ' cares deeply about ' + focus + ', and it shapes how she plans every lesson.', 'At the heart of her teaching is ' + focus + '.']));
        if (win) S.push(pick(['One moment she is proud of: ' + win + '.', 'A recent highlight — ' + win + ' — showed her what students can do when they own their learning.', 'Her classroom recently celebrated a milestone: ' + win + '.']));
        S.push(pick(['At PDSC 2027 she shares ' + topic + ', with practical steps any teacher can try the next day.', 'In her PDSC 2027 session on ' + topic + ', she shows what she did, why it worked and how you can adapt it.', 'Her PDSC 2027 session, on ' + topic + ', is honest, practical and ready to use in your own class.']));
        if (bel) S.push(pick([first + ' believes that ' + bel + '.', 'She teaches by one simple belief: ' + bel + '.']));
        if (hum) S.push(pick(['Outside school, she ' + hum + '.', 'When she is not teaching, ' + first + ' ' + hum + '.']));
        const pads = ['She enjoys learning alongside colleagues and is always happy to swap ideas after a session.', 'Her students would say her lessons are the ones where time flies.', 'She is convinced that the best professional learning happens when teachers share what really happens in class.', 'She hopes her story encourages other teachers to try one small change and see where it leads.'];
        let bio = S.join(' '); for (const pd of pads.sort(() => Math.random() - 0.5)) { if (bio.split(/\s+/).length >= 85) break; bio += ' ' + pd; }
        if (st.bgPron === 'he') bio = bio.replace(/taught her that/g, 'taught him that').replace(/\bshe\b/g, 'he').replace(/\bShe\b/g, 'He').replace(/\bher\b/g, 'his').replace(/\bHer\b/g, 'His');
        return { bgOut: bio.split(/\s+/).slice(0, 150).join(' ') }
      }
      S.push(pick(T === 'formal' ? [full + ' adalah ' + role + at + ' di Sekolah Pribadi Depok' + (yrs ? ' dengan pengalaman mengajar ' + yrs + ' tahun.' : '.'), full + ' bertugas sebagai ' + role + at + ' di Sekolah Pribadi Depok' + (yrs ? ' dan telah mengajar selama ' + yrs + ' tahun.' : '.')]
        : T === 'warm' ? [full + ' mengajar sebagai ' + role + at + ' di Sekolah Pribadi Depok' + (yrs ? '; ' + yrs + ' tahun di kelas mengajarkannya bahwa perubahan kecil justru paling bermakna.' : ', tempat setiap pelajaran menjadi kesempatan mencoba hal baru.'), 'Sudah ' + (yrs || 'beberapa') + ' tahun ' + full + ' menjadi ' + role + at + ' di Sekolah Pribadi Depok, dan ia tetap menantikan setiap Senin pagi.']
        : [full + ' percaya bahwa satu kelas bisa mengubah hidup seseorang. Sebagai ' + role + at + ' di Sekolah Pribadi Depok' + (yrs ? ', ia membuktikannya selama ' + yrs + ' tahun.' : ', ia membuktikannya setiap hari.'), 'Setiap hari ' + full + ' masuk kelas sebagai ' + role + at + ' di Sekolah Pribadi Depok dengan satu pertanyaan: bagaimana hari ini bisa lebih baik dari kemarin?']));
      S.push(pick(['Fokus utamanya adalah ' + focus + '.', first + ' sangat peduli pada ' + focus + ', dan hal itu mewarnai setiap rencana pembelajarannya.', 'Inti dari cara mengajarnya adalah ' + focus + '.']));
      if (win) S.push(pick(['Salah satu momen yang ia banggakan: ' + win + '.', 'Pencapaian terbarunya, ' + win + ', menunjukkan apa yang bisa dilakukan siswa saat mereka memiliki pembelajarannya.']));
      S.push(pick(['Di PDSC 2027 ia membagikan ' + topic + ', lengkap dengan langkah praktis yang bisa langsung dicoba esok hari.', 'Dalam sesi PDSC 2027 tentang ' + topic + ', ia menceritakan apa yang ia lakukan, mengapa berhasil, dan bagaimana Bapak dan Ibu dapat menyesuaikannya.']));
      if (bel) S.push(pick([first + ' meyakini bahwa ' + bel + '.', 'Ia mengajar dengan satu keyakinan sederhana: ' + bel + '.']));
      if (hum) S.push(pick(['Di luar sekolah, ia ' + hum + '.', 'Saat tidak mengajar, ' + first + ' ' + hum + '.']));
      const pads = ['Ia senang belajar bersama rekan guru dan selalu terbuka untuk bertukar ide.', 'Siswanya bilang, di kelasnya waktu terasa cepat berlalu.', 'Baginya, pembelajaran profesional terbaik lahir ketika guru berbagi apa yang benar-benar terjadi di kelas.', 'Ia berharap ceritanya mendorong guru lain mencoba satu perubahan kecil.'];
      let bio = S.join(' '); for (const pd of pads.sort(() => Math.random() - 0.5)) { if (bio.split(/\s+/).length >= 85) break; bio += ' ' + pd; }
      return { bgOut: bio.split(/\s+/).slice(0, 150).join(' ') }
}
