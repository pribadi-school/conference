# PDSC 2027 implementation plan

**Approved 15 December 2026** · Pribadi Depok School Conference · 1–4 February 2027 · Asia/Jakarta (WIB)

Build one mobile-first web application for participants, speakers and the committee at `conference.pribadidepok.sch.id`. The first milestone will prove sign-in, database access and deployment before we build the portals. This document covers planning only.

## Approved decisions

| Question | Agreed behaviour |
| --- | --- |
| Which bio length should speakers follow? | Use **80–150 words** from the brief and Speaker board. The exported [web guide](design-export/speaker-guide/index.html) still says 60 words maximum. Align the served guide and check both PDFs before launch. Preserve the original export. |
| Can an attendee claim a session outside their plan? | Yes. A valid code during the open window proves attendance. The plan helps people choose sessions. Include all four keynotes automatically in the plan and count each toward attendance only after code entry. |
| Who can see work in progress? | Speakers see their own profiles and assigned sessions. Duo partners edit one shared session. The committee can review saved drafts. Public pages display only explicitly published versions. Approval and publication are separate actions. |
| When are certificates available? | Automatically issue a participant PDF when all four daily requirements are met. Make speaker appreciation certificates available after the committee confirms the session aired. Allow the committee to issue eligible certificates in batches and resend existing ones. |
| How long do daily challenges run? | From registration opening through 4 February 2027 inclusive, with a new challenge at midnight WIB. One shared record per account, including speakers who also participate. |

## Design review

Reviewed the [export notes](design-export/README.md), [six boards](design-export/design/boards/), [modular sources](design-export/design/source/), [24 screenshots](design-export/screenshots/) and [programme data](design-export/assets/data/conference-data.json). Follow the brief for production rules and the current boards for layout, language and interactions. Use screenshots to check appearance where they agree with the boards.

| Reference | What to preserve or resolve |
| --- | --- |
| [Main](design-export/design/boards/Main.dc.html) | Logo flies into the header, blue ring and red sphere over a navy background, section navigation, countdown, statistics, keynotes, day tabs, plan summary, five joining steps and FAQ. Preserve [gold portraits and plan controls](design-export/screenshots/m_prog.png) and the [duo detail panel](design-export/screenshots/m_modal.png). |
| [Login](design-export/design/boards/Login.dc.html) and [SpeakerLogin](design-export/design/boards/SpeakerLogin.dc.html) | Use the [two-column sign-in layout](design-export/screenshots/s_login.png), stacked on phones. Explain which Google accounts qualify. Replace direct dashboard links with real sign-in. |
| [Participant](design-export/design/boards/Participant.dc.html) | Keep the [progress rings and plan summary](design-export/screenshots/p_home.png). Use the current, scrollable Welcome page in place of the older welcome overlay. Show check-in, Sudoku and quiz as in the [current challenge](design-export/screenshots/s_quiz.png). Omit the older word game. |
| [Speaker](design-export/design/boards/Speaker.dc.html) | Preserve the [Chair’s bilingual letter](design-export/screenshots/s_welcome.png), eight preparation steps, speaker badge, editable generator previews, recording stages, searchable library and [gold share card](design-export/screenshots/s_share.png). |
| [Admin](design-export/design/boards/Admin.dc.html) | Follow the board for the PIN screen, charts, filters, review controls and day-by-day operations. No separate admin screenshot is supplied. Replace simulated analytics and demo controls with database values and meaningful empty states. |

**Visual system.** Use bundled Plus Jakarta Sans for headings and Inter for body text, weights 400–800. Retain navy `#06112A`, deep blue `#0A1F4A`, primary `#0563AE`, bright blue `#2F8CFF`, sky `#9FD0FF`, red `#C8102E` and speaker gold `#F0D488` / `#B8862F`. Keep the 250 px blue sidebar, pale blue workspace, white cards, search, unread badges and user controls. Switch to the compact menu at 960 px and collapse landing navigation at 880 px.

**Source mapping.** The boards use `DCLogic`, custom elements and `/_blob/` paths. Translate them into EJS partials, CSS and small JavaScript modules. Follow [build.py](design-export/design/source/build.py) for the active `p_body2`, `s_body2`, `p_script2`, `s_script2`, admin and shared fragments. Replace prototype asset IDs with local files. Keep the ZIP, design sources, screenshots, demo identities and simulated PIN out of production.

## Pages and routes

Paths below are proposed browser routes. Each portal has a shared navigation layout. GET requests render pages and read data. Use CSRF-protected POST requests for changes, including sign-out, with server-side authorization on every request.

| Area | Routes | Behaviour |
| --- | --- | --- |
| Public | `/`, `/programme/:sessionId`, `/verify/:code` | Landing page, accessible speaker and session details, and public certificate verification with minimal recipient and event details. |
| Identity | `/login`, `/auth/google`, `/auth/google/callback`, `/speaker/auth/google`, `/speaker/auth/google/callback`, `/logout` | Separate participant and school sign-in flows. Preserve the intended portal and pending plan through the redirect. |
| Participant | `/participant/register`, `/participant`, then `/participant/{dashboard,programme,watch,daily,certificate,share,announcements}` | On first registration collect certificate name, school or institution, role and city. Default to the Chair’s welcome. Support search, language filters, plan changes, live video, code feedback and daily progress. |
| Speaker | `/speaker`, then `/speaker/{overview,profile,session,daily,announcements,stream,programme,share,resources,certificate}` | Show school sign-in to guests and Welcome to authorized speakers. Highlight their own slot, partner, registrant count, checklist, committee comments and recording schedule. |
| Guide | `/speaker/guide`, `/speaker/guide/{en,id}.pdf` | Serve the bilingual guide with working image paths, portal links, language switch and both downloads. |
| Committee | `/admin`, `/admin/pin`, `/admin/lock`, then `/admin/{submissions,video,programme,streams,announcements,participants,certificates,resources,quiz,settings}` | Google sign-in and PIN before dashboard access. Provide review, publishing, roster management, rehearsal tracking, schedule editing, codes, reports and content controls. |

Key actions include `POST /participant/plan/:sessionId`, `/participant/attendance`, `/speaker/profile`, `/speaker/session/:id/{draft,submit}`, `/admin/revisions/:id/{approve,request-changes,publish}` and `/admin/sessions/:id/codes/{generate,open,close}`. Both portals use `POST /daily/{check-in,sudoku,quiz}` and `/announcements/:id/read`. Restrict PDF downloads to the recipient or committee and CSV export to authorized admins.

## Workflows and acceptance rules

### Programme and attendance

- Seed four keynotes and 40 teaching sessions from the JSON. The 32 solo and eight duo sessions account for 48 teachers. The landing total of 52 educators includes the four keynote speakers. Treat seed names as provisional. The JSON contains no verified account mapping, final talk titles or abstracts.
- Each day opens at 09.00, followed by the required 09.15–10.00 keynote, four morning talks, lunch from 12.00–13.00 and six afternoon talks. Talks last 25 minutes on half-hour starts. The last ends at 15.55 and closing runs to 16.05. Use one YouTube Live URL per day. Start the countdown against 1 February 2027 at 09.00 WIB.
- Store guest selections in the anonymous server session. Merge them once with existing account selections after sign-in, including first-time registration. Keep stable talk IDs when admins reorder fixed time slots. Never infer attendance from selections.
- Show the day’s embedded broadcast with a YouTube fallback. Admins generate, display, schedule and close one active code per talk or keynote. Validate the selected session, code and server time in one transaction. Accept from opening time until just before closing. Reject expired or superseded codes and count repeat submissions once.
- Require **five distinct attended events each day, including that day’s keynote**, for at least 20 overall. Extra attendance on another day cannot compensate. Keep the brief’s threshold fixed despite the prototype’s editable field. Generate PDFs server-side with PDFKit, recipient, event, actual attendance total where applicable, signatories and a unique verification code. Preserve issued details on resend.

### Speaker preparation and committee review

- Profile includes name with academic title, role, photo or initials, zoom, Original / Soft blue / Duotone filters, bio guidance and word count. Allow incomplete drafts. Apply the bio requirement before publication.
- My session includes title, topic, English / Bahasa Indonesia / Mixed, suggested 3–5 keywords, 30–250 word abstract, slides link, references and related talks. Require title, topic, language, abstract and slides on submission. Show links and citations with the published session.
- Port `genBio`, `sugTitles` and `genAbstract` from [s_script2.js](design-export/design/source/s_script2.js). Keep browser-only templates, tone and language choices, four abstract prompts, regeneration, explicit **Use** actions and **Back to my own title**. No external AI service.
- Save profile, save draft and submit each create a timestamped revision with author. Check the last edited version to prevent one partner overwriting another. Show unsaved speakers as “Not started”. Refresh the committee list while visible and show differences from the previous revision.
- Review the exact submitted version. Record approval or a request for changes with a comment. Publish approved profiles and sessions independently. Keep subsequent drafts private, including photos. If one duo profile is unpublished, show only the published speaker and a neutral placeholder.
- Track rehearsal, recording, editing and premiere per session. The final two checklist items come from committee updates. Provide the seven-part 25-minute outline, searchable reference themes, logo and guide downloads. Show “Link coming soon” until the slide template URL is supplied.

### Shared features and administration

- Keep [common.js](design-export/design/source/common.js) canvas rendering for 1080 × 1920 stories and 1080 × 1350 feed PNGs. Use participant blue or speaker gold, optional photo, initials, Instagram icon and `sekolahpribadi`. Preserve `#PDSC2027`, `@sekolahpribadi` in captions and the [Instagram follow link](https://www.instagram.com/sekolahpribadi/).
- Choose one 6×6 Sudoku with 2×3 boxes and two distinct questions per WIB date from the 40-question bank. Freeze that day’s questions and choices so admin edits affect future days. Validate the grid and answers on the server. Save the first answer per question and show explanations. Award one stamp each for check-in, solving and two correct answers. Compute the check-in streak, total and 14-day history server-side.
- Support pinned announcements to everyone, speakers or participants, unread counts and optional email. Provide participant search and spreadsheet-safe CSV, eligibility lists, signatories, certificate resend, resource and quiz editing, registration and visibility switches, attendance controls and a website banner.

## Application and data model

Use the requested Node.js 20 target with Express, EJS, vanilla JS, pooled `mysql2` connections and `express-mysql-session`. Confirm the host’s available and supported Node versions before production deployment. Keep application login sessions separate from programme sessions. Apply numbered SQL migrations with `npm run migrate`, repeatable sample seeds with `npm run seed` and local startup with `npm run dev`.

| MySQL 8 tables | Integrity rules |
| --- | --- |
| `users`, `user_roles`, `participant_profiles`, `speaker_allowlist`, `admin_pins`, `web_sessions` | Unique Google subject, multiple roles per account, explicit school email mapping and hashed PINs. |
| `conference_days`, `programme_slots`, `sessions`, `speakers`, `session_speakers`, `session_references`, `related_sessions`, `plans` | One assignment per slot, ordered solo or duo links, unique user and talk pairs. |
| `speaker_revisions`, `session_revisions`, `reviews`, `production_status`, `uploads` | Immutable snapshots, working and published version IDs, review author, comments and protected media paths. |
| `streams`, `session_codes`, `attendance`, `certificates` | Unique day stream, code validity interval, one attendance per account and session, unique verification code and one issue per recipient, event and certificate type. |
| `announcements`, `announcement_reads`, `mail_queue`, `resource_categories`, `resources`, `settings`, `audit_log` | Audience rules, unique reads, retryable mail delivery and recorded committee changes. |
| `daily_challenges`, `daily_checkins`, `daily_sudoku`, `quiz_questions`, `quiz_answers` | One puzzle set per local date, one check-in and solve per account and date, one answer per daily question. |

Store instants in UTC and calculate event dates, code windows and day boundaries in Asia/Jakarta. Use parameterized SQL, transactions and unique constraints for concurrent updates.

## Sign-in, hosting and release

- Validate Google identity and OAuth state server-side. Participants may use any verified Google account. Speaker access requires the verified `hd` claim **and** email domain to equal `pribadidepok.sch.id`, plus an active allowlist entry. Admin access requires an `ADMIN_EMAILS` match or database admin role plus a bcrypt PIN set with `npm run set-admin-pin`. Locking clears elevated access.
- Use Helmet, escaped templates, CSRF protection, secure HTTP-only production cookies, session rotation and rate limits for sign-in, PIN and attendance. Validate file contents and size for JPEG, PNG and WebP up to 5 MB. Re-encode with Sharp or Jimp and store outside the web root. Serve only authorized versions.
- Use `app.js` and `process.env.PORT` under cPanel Passenger. Document `DB_*`, `SESSION_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BASE_URL`, `ADMIN_EMAILS`, `UPLOAD_DIR` and `MAIL_*` in `.env.example`. Keep secrets and uploads outside Git. Run scheduled email jobs as bounded CLI tasks via cPanel cron.
- Production OAuth callbacks are `https://conference.pribadidepok.sch.id/auth/google/callback` and `https://conference.pribadidepok.sch.id/speaker/auth/google/callback`.
- The [conference repository](https://github.com/pribadi-school/conference) was empty at project start. Keep the original export local. Plan one tested commit per milestone on `main`. The deployment target is cPanel Git at `~/repositories/conference`. Use `.cpanel.yml` to copy an explicit set of runtime files into `~/conference-app`, preserve configuration and uploads, then touch `tmp/restart.txt`.

## Milestones and checks

| Stage | Deliverable | Pass condition |
| --- | --- | --- |
| A | Express foundation, migrations, seeds, Google sign-in, PIN and Passenger deployment | Local MySQL setup is repeatable. Verify allowed and denied accounts, session persistence and a deployed hello page when host access is available. |
| B | Landing, sign-in, onboarding and participant portal | Guest selections survive OAuth, search and filters work, and only published content appears. Verify mobile Welcome and both card sizes. |
| C | Speaker portal, guide, resources and generators | Reload saved work, exercise duo edit conflicts, verify title undo, reject invalid images and open both guide PDFs. |
| D | Committee tools, programme, review and communications | Demonstrate draft → submission → changes → approval → publication. Check audience filtering, CSV, schedule changes and restricted access. |
| E | Broadcast codes, attendance and certificates | Test opening and closing boundaries, duplicate requests, missing keynotes, uneven days, both certificate types, verification and resend. |
| F | Shared daily challenge and quiz editor | Two accounts receive identical daily content. Verify midnight rollover, streaks, answer locking and no duplicate stamps across roles. |
| G | Visual review, accessibility, performance, tests and `DEPLOY.md` | Compare against boards and screenshots at desktop size. Test every page at 360 px, keyboard navigation, focus return, long names, reduced motion, empty states and interrupted requests. Rehearse deployment and rollback. |

Lazy-load Three.js only when appropriate, provide a static fallback for reduced motion and low-power devices, optimize images and cache versioned assets. Record automated test results separately from live checks that require hosting access.

**Inputs needed before launch** include the confirmed speaker and keynote email roster, slide template, signatories, four stream URLs, Google and SMTP configuration, MySQL credentials, Git access and cPanel settings. Keep real credentials in the deployment environment. The final deployment guide will cover setup, migrations, cron, backups, restart, rollback and verification.

**Milestone A scope** includes local testing and a public main branch commit. Live cPanel deployment and Google client verification are deferred.
