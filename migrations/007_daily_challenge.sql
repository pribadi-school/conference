CREATE TABLE IF NOT EXISTS quiz_questions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  prompt VARCHAR(350) NOT NULL,
  options JSON NOT NULL,
  correct_index TINYINT UNSIGNED NOT NULL,
  explanation VARCHAR(1000) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  revision INT UNSIGNED NOT NULL DEFAULT 1,
  CHECK (correct_index <= 3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS quiz_bank_lock (
  id TINYINT UNSIGNED PRIMARY KEY
) ENGINE=InnoDB;

INSERT IGNORE INTO quiz_bank_lock VALUES (1);

CREATE TABLE IF NOT EXISTS daily_challenges (
  challenge_date DATE PRIMARY KEY,
  puzzle CHAR(36) CHARACTER SET ascii NOT NULL,
  questions JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS daily_stamps (
  user_id INT UNSIGNED NOT NULL,
  challenge_date DATE NOT NULL,
  kind ENUM('check-in','sudoku','quiz') NOT NULL,
  awarded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id,challenge_date,kind),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (challenge_date) REFERENCES daily_challenges(challenge_date)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS daily_quiz_answers (
  user_id INT UNSIGNED NOT NULL,
  challenge_date DATE NOT NULL,
  position TINYINT UNSIGNED NOT NULL,
  choice TINYINT UNSIGNED NOT NULL,
  correct BOOLEAN NOT NULL,
  answered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id,challenge_date,position),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (challenge_date) REFERENCES daily_challenges(challenge_date),
  CHECK (position <= 1 AND choice <= 3)
) ENGINE=InnoDB;

-- The 40 education questions approved with the conference design.
INSERT IGNORE INTO quiz_questions (id,prompt,options,correct_index,explanation) VALUES
(1,'Bloom’s Taxonomy (revised) puts which level at the top?','["Create","Evaluate","Analyse","Apply"]',0,'The 2001 revision places Create above Evaluate.'),
(2,'“Formative assessment” is mainly used to…','["Adjust teaching while learning happens","Rank students at the end of term","Certify a final grade","Compare schools"]',0,'It is assessment for learning: feedback that changes the next step.'),
(3,'Vygotsky’s Zone of Proximal Development describes what a learner can do…','["With guidance, not yet alone","Without any help","Only in groups of four","After a test"]',0,'The ZPD sits between independent ability and what is possible with support.'),
(4,'An “exit ticket” is usually given…','["In the last minutes of a lesson","Before the lesson starts","Only in exams","At parent meetings"]',0,'A quick check at the end shows what stuck.'),
(5,'“Think–Pair–Share” starts with…','["Individual thinking time","Whole-class discussion","A written test","Teacher lecture"]',0,'Students think alone first, then pair, then share.'),
(6,'The “growth mindset” idea is most linked to…','["Carol Dweck","Jean Piaget","Maria Montessori","John Dewey"]',0,'Dweck’s research popularised fixed vs growth mindset.'),
(7,'“Wait time” after asking a question improves answers. A good minimum is about…','["3 seconds","Half a second","30 seconds","One minute"]',0,'Mary Budd Rowe found about 3 seconds raised answer quality.'),
(8,'Retrieval practice means…','["Recalling information from memory","Re-reading notes","Highlighting the textbook","Copying the board"]',0,'Pulling knowledge out strengthens memory more than re-reading.'),
(9,'Spacing your revision over days is better than…','["Cramming in one sitting","Sleeping well","Testing yourself","Teaching a friend"]',0,'The spacing effect beats massed practice.'),
(10,'In Cambridge’s learner attributes, learners are confident, responsible, reflective, innovative and…','["Engaged","Obedient","Competitive","Silent"]',0,'Cambridge learners are confident, responsible, reflective, innovative and engaged.'),
(11,'“Scaffolding” in teaching is support that…','["Is gradually removed","Stays forever","Replaces practice","Is only for gifted students"]',0,'Good scaffolds fade as the learner grows independent.'),
(12,'Differentiation means…','["Adapting teaching to learners’ needs","Giving everyone the same worksheet","Separating classes by age","Grading on a curve"]',0,'Content, process or product can be adapted.'),
(13,'A rubric is mainly a tool for…','["Making success criteria clear","Taking attendance","Seating plans","Timetabling"]',0,'It shows what quality looks like at each level.'),
(14,'“Kurikulum Merdeka” uses which project for character building?','["P5 (Projek Penguatan Profil Pelajar Pancasila)","UN","KKM","Ujian Sekolah"]',0,'P5 strengthens the Pancasila Student Profile.'),
(15,'Profil Pelajar Pancasila has how many dimensions (2022 version)?','["Six","Four","Eight","Ten"]',0,'Six dimensions, including bernalar kritis and kreatif.'),
(16,'Inquiry-based learning starts from…','["A question or problem","A summary of answers","A multiple-choice test","Copying notes"]',0,'Students investigate a question to build understanding.'),
(17,'Cognitive load theory suggests teachers should…','["Avoid overloading working memory","Add as many visuals as possible","Speak and show long text at once","Skip worked examples"]',0,'Working memory is limited; worked examples help novices.'),
(18,'A “worked example” is most useful for…','["Beginners learning a new skill","Experts only","Final exams","Homework punishment"]',0,'Novices learn faster by studying solved steps.'),
(19,'“Flipped classroom” means students…','["Meet new content at home, practise in class","Teach the whole lesson","Sit facing the back","Skip homework"]',0,'Class time is freed for practice and feedback.'),
(20,'Feedback is most effective when it is…','["Specific and actionable","Only a grade","Given weeks later","Public and general"]',0,'Students need to know what to do next.'),
(21,'SOLO taxonomy was developed by…','["Biggs and Collis","Bloom and Krathwohl","Gardner","Skinner"]',0,'SOLO describes growing complexity of understanding.'),
(22,'Howard Gardner is known for the theory of…','["Multiple intelligences","Operant conditioning","Hierarchy of needs","Mastery learning"]',0,'He proposed several kinds of intelligence.'),
(23,'Maslow’s hierarchy reminds teachers that learning is easier when students…','["Feel safe and their basic needs are met","Are always tested","Sit in rows","Work alone"]',0,'Safety and belonging come before self-actualisation.'),
(24,'“Ki Hajar Dewantara” is honoured on Indonesia’s National Education Day, which falls on…','["2 May","17 August","25 November","21 April"]',0,'Hardiknas is 2 May, his birthday.'),
(25,'Hari Guru Nasional in Indonesia is celebrated on…','["25 November","2 May","10 November","1 June"]',0,'It marks the founding of PGRI in 1945.'),
(26,'“Ing ngarsa sung tuladha” means a teacher in front should…','["Set an example","Give orders","Stay silent","Follow behind"]',0,'Leading by example — Ki Hajar Dewantara’s first principle.'),
(27,'“Tut wuri handayani” means the teacher…','["Encourages from behind","Leads from the front","Builds from the middle","Judges at the end"]',0,'It is the motto on Indonesia’s education emblem.'),
(28,'A KWL chart asks students what they Know, Want to know, and…','["Learned","Liked","Lost","Listed"]',0,'K–W–L frames inquiry before and after learning.'),
(29,'Project-based learning ends ideally with…','["A public product or presentation","A silent test only","No reflection","A copied answer key"]',0,'An authentic audience raises quality.'),
(30,'“Mastery learning” means students move on when they…','["Have shown they understand","Reach the next week","Are the oldest","Finish the book"]',0,'Progress follows evidence of mastery, not time.'),
(31,'Peer assessment works best when students have…','["Clear criteria and examples","No guidance","Only grades to give","Secret names"]',0,'Criteria make peer feedback useful.'),
(32,'The “testing effect” shows that low-stakes quizzes…','["Improve long-term memory","Only cause stress","Waste lesson time","Replace teaching"]',0,'Quizzing is a powerful learning tool.'),
(33,'Dual coding combines…','["Words and visuals","Two languages only","Two teachers","Two tests"]',0,'Pairing words with images aids memory.'),
(34,'“Cold calling” means the teacher…','["Chooses who answers, not only raised hands","Calls parents","Turns off the AC","Ends the lesson"]',0,'It keeps everyone thinking.'),
(35,'A “hinge question” is used to…','["Check understanding before moving on","Start the year","Punish late work","Choose a class leader"]',0,'Answers show whether to reteach or continue.'),
(36,'Metacognition is…','["Thinking about one’s own thinking","Memorising facts","Group singing","Fast reading"]',0,'Planning, monitoring and evaluating one’s learning.'),
(37,'UDL (Universal Design for Learning) offers multiple means of engagement, representation and…','["Action and expression","Punishment","Ranking","Homework"]',0,'UDL’s third principle is action and expression.'),
(38,'Interleaving means practising…','["Mixed problem types together","One topic for a month","Only easy tasks","Without feedback"]',0,'Mixing types helps learners choose strategies.'),
(39,'A “Do Now” task is done…','["As students enter the room","At home only","After the bell","During exams"]',0,'It settles the class and activates prior knowledge.'),
(40,'Restorative practice in schools focuses on…','["Repairing harm and relationships","Longer detentions","Public shaming","Removing recess"]',0,'It asks who was affected and how to make it right.');
