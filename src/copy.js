const I = {
  wave: 'M4 12c3-6 5-6 8 0s5 6 8 0M4 18c3-6 5-6 8 0s5 6 8 0',
  puzzle: 'M4 4h6v3a2 2 0 1 0 4 0V4h6v6h-3a2 2 0 1 0 0 4h3v6h-6v-3a2 2 0 1 0-4 0v3H4z',
  home: 'M3 11l9-8 9 8M5 10v10h14V10',
  cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  live: 'M2 6h20v12H2zM10 9l5 3-5 3z',
  award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM8.5 13.5L7 22l5-3 5 3-1.5-8.5',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4' };
const navItems = [
  ['welcome', 'Welcome', I.wave],
  ['dashboard', 'Dashboard', I.home],
  ['programme', 'My programme', I.cal],
  ['watch', 'Watch live', I.live],
  ['daily', 'Daily challenge', I.puzzle],
  ['certificate', 'Certificate', I.award],
  ['share', 'Share card', I.share],
  ['announcements', 'Announcements', I.bell]
]

module.exports = { navItems,
      stats: [{ n: '4', l: 'Days online' }, { n: '4', l: 'Keynotes' }, { n: '40', l: 'Sessions' }, { n: '52', l: 'Educators' }, { n: 'Free', l: 'Registration' }],
      steps: [
        { n: '1', t: 'Sign in with Google', d: 'Use any Google account. Registration is free.' },
        { n: '2', t: 'Choose your sessions', d: 'Pick the topics you want from 40 sessions across four days.' },
        { n: '3', t: 'Watch live online', d: 'Your dashboard links each session to its live stream.' },
        { n: '4', t: 'Confirm attendance', d: 'Enter the attendance code shown during each session.' },
        { n: '5', t: 'Get your certificate', d: 'Attend 5 sessions a day, keynote included, and download it.' }
      ],
      faqs: [
        { q: 'Is the conference free?', a: 'Yes. Registration and all sessions are free of charge.' },
        { q: 'Where do I watch the sessions?', a: 'All sessions are streamed live online. After you register, your dashboard shows the link for each session you picked.' },
        { q: 'How do I register?', a: 'Sign in with your Google account, then add the sessions you want to your plan.' },
        { q: 'How do I get a certificate?', a: 'Attend at least 5 sessions each day, including that day\'s keynote (20 in total), and confirm your attendance with the code shown in each session. Your certificate then appears in your dashboard.' },
        { q: 'Who are the speakers?', a: 'All keynote and session speakers are teachers and school leaders of Sekolah Pribadi Depok.' }
      ]
}
