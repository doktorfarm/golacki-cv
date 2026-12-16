// ─────────────────────────────────────────────────────────────
//  All site copy in one place. Edit here, not in the components.
//  Fields set to `null` or `TODO` show on the dev server as dashed
//  "to fill in" placeholders.
// ─────────────────────────────────────────────────────────────

export const TODO = null

export const person = {
  name: 'Krzysztof Gołacki',
  short: 'K. Gołacki',
  roles: 'Medical student, future cardiac surgeon, tool builder',
  city: 'Gdańsk, Poland',
  email: 'krzysztofgolacki@gmail.com',
  cvUrl: 'assets/Krzysztof-Golacki-CV.pdf',
  cvNote: 'Publications, internships, certificates. PDF in Polish, 4 pages',
}

export const hero = {
  kicker: 'medical student, future cardiac surgeon',
  // Cycle one by one next to the name
  roles: ['future cardiac surgeon', 'medical student', 'MPharm', 'app builder'],
  claim: 'Heading for cardiac surgery. Building tools along the way.',
  // The same headline split into lines (each slides in on its own)
  lines: ['Heading for', 'cardiac surgery.', 'Building tools', 'along the way.'],
  lead: 'I study medicine to become a paediatric cardiac surgeon. I gained my first experience on a paediatric cardiac surgery ward. Alongside, I build apps for doctors, researchers and students.',
  // Short facts under the headline
  facts: [
    ['5th year', 'of medicine, Medical University of Gdańsk'],
    ['2 × MSc', 'pharmacy and biology'],
    ['3 trials', 'clinical, at LabCorp: oncology, pulmonology'],
    ['4 papers', 'incl. Pharmaceutics and Molecules'],
  ],
  seeking: {
    label: 'Where I am heading',
    text: 'I want to become a paediatric cardiac surgeon. I gained my first experience on a paediatric cardiac surgery ward, and today I combine medical school with work in a pharmacy, clinical research and building tools. I bring knowledge of the patient, the drug and the trial data, careful documentation, and tools that take manual work off the team.',
  },
}

export const marquee = ['Cardiac surgery', 'Medicine', 'Pharmacy', 'Clinical trials', 'Health tech', 'Medical writing', 'Genetics']

export const projects = [
  {
    key: 'gen',
    name: ['Gen', 'Code'],
    meta: ['Clinical genetics', 'Web app, beta'],
    url: 'https://doktorfarm.github.io/gencode/',
    description:
      'Takes a genetic test result from DNA variant to clinical report in one place: ACMG classification, a pedigree of up to four generations and a testing plan for relatives. It keeps laboratory facts apart from clinical inference, and every criterion shows its source.',
    tags: ['ACMG classification', 'Pedigree I–IV', 'ClinVar, gnomAD, PubMed', 'PL / EN'],
    tech: [],
    points: [
      'Each case in six tabs: result, family, next steps, literature, for the patient and technical details',
      'Literature from PubMed (human studies only): new reports, case reports, reviews and guidelines, sorted by date or citations',
      'An AI-written report is reviewed and corrected before it is shown, and its record says what came from AI, rules or databases',
      'A plain-language report and a printable patient sheet, shared by link with no server',
    ],
    shots: {
      desktop: [
        ['gencode-app', 'GenCode workspace: NF1 case on the Result tab with ACMG class 5, allele fraction and inheritance risk'],
        ['gencode-start', 'GenCode home page with the headline “From DNA variant to clinical report”'],
      ],
      phone: 'gencode-phone',
      phoneAlt: 'GenCode on a phone: NF1 case with the tab bar, PVS1 criterion and pathogenicity class',
    },
  },
  {
    key: 'glu',
    name: ['Gluko', 'Care'],
    meta: ['Type 1 diabetes, CGM', 'Web app, PWA, demo'],
    url: 'https://github.com/doktorfarm/GlukoCare',
    description:
      'A working prototype of CGM alerts and care coordination for children with type 1 diabetes. A simulated sensor feeds the diabetes clinic, an alert escalates from caregiver A to B and then to an on-call desk, and a clinic and an emergency department work one case together, each in its own system. All data are fictional.',
    tags: ['CGM alerts', 'Clinic ⇄ ED handover', 'ISPAD 2022', 'Fictional data'],
    tech: [],
    points: [
      'Sent, delivered, read and taken over are separate steps, and no contact leaves the case open',
      'Handover card, triage, discharge and a recalculated care plan between the clinic and the emergency department',
      'Recommendations checked against ISPAD 2022 targets, each with its source. No doses, no orders',
      'Installs as an app and works offline, but readings and alerts never come from cache',
    ],
    shots: {
      desktop: [
        ['glukocare-case', 'GlukoCare clinic and emergency department view: one fictional case from admission to a closed loop, with the care plan and DKA criteria'],
        ['glukocare-network', 'GlukoCare care network: the clinic at the centre, with on-call, school team and volunteer tasks and their states'],
      ],
    },
  },
  {
    key: 'start',
    name: ['Start', 'ownia'],
    meta: ['For first-year students', 'Web app, PWA'],
    url: TODO, // public address once deployed (locally: localhost:5173/welcome)
    description:
      'A guide to the first weeks of university, piloted with first-year students at the Medical University of Gdańsk. One short step a day, a campus map, events with QR tickets and a mentor from an older year. Separate dashboards for the student, mentor, teacher and an administrator who sees aggregate data only.',
    tags: ['Onboarding', 'Mentoring', 'Offline mode', 'PL / EN'],
    tech: ['React', 'TypeScript', 'Vite', 'React Router'],
    // Short specifics under the description
    points: [
      'An onboarding plan in three phases: before the start, first week, first month',
      'Four roles with their own dashboards and permissions',
      'The mentor never sees the student’s grades or personal data',
      'Interface in Polish and English, light and dark theme',
    ],
    // Screenshots: names from media/ (npm run images)
    shots: {
      // several screenshots rotate in one frame
      desktop: [
        ['startownia-panel', 'Student dashboard in Startownia: greeting, a mood check-in and onboarding plan progress'],
        ['startownia-start', 'Startownia welcome page with an isometric campus'],
      ],
      phone: 'startownia-plan',
      phoneAlt: 'Startownia on a phone: onboarding plan split into three phases',
    },
  },
  {
    key: 'stn',
    wip: true, // shows an "under construction" badge and an animated stand-in
    name: ['STN ', 'Platform'],
    meta: ['Multimodal student platform', 'Under construction'],
    url: TODO,
    description:
      'Under construction. A multimodal platform for students, built in the same visual system as this site: live simulations, telemetry and one place to work. Details and screenshots soon.',
    tags: ['In development', 'Multimodal', 'For students'],
    tech: [],
  },
  {
    key: 'cal',
    draft: true, // hidden on the site until it has a description and screenshots
    name: ['Calendat', 'Stud'],
    meta: ['For students', 'Web app'],
    url: TODO,
    description: TODO,
    tags: [],
    tech: [TODO, TODO, TODO],
  },
]

export const about = {
  text: 'I am a fifth-year medical student with master’s degrees in pharmacy and biology. Above all, I want to become a paediatric cardiac surgeon. I have worked at the bedside in paediatric cardiac surgery, at a CRO, as a medical writer and in a pharmacy. So I know what a problem looks like from every side before I start building a solution.',
}

// `to: null` = "now"
export const experience = [
  { from: '2025', to: null, role: 'Chief Operating Officer', org: 'Sarovi, Warsaw', tag: 'Business' },
  { from: '2025', to: '2026', role: 'Medical Writer', org: 'Clinical Research Support Centre, Medical University of Gdańsk', tag: 'Research' },
  { from: '2025', role: 'Physician assistant', org: 'Paediatric Cardiac Surgery Ward, St. Adalbert Hospital, Gdańsk', tag: 'Clinical' },
  { from: '2024', to: null, role: 'Pharmacist', org: 'Gemini Pharmacy, Gdańsk', tag: 'Pharmacy' },
  { from: '2024', to: '2026', role: 'Supervising pharmacist', org: 'Apteka pod Wagą, Zwoleń', tag: 'Pharmacy' },
  { from: '2021', to: '2022', role: 'Project Coordinator', org: 'LabCorp (Covance), Warsaw', tag: 'CRO' },
  { from: '2016', to: '2021', role: 'Biologist', org: 'Medical University of Gdańsk', tag: 'Laboratory' },
]

export const education = [
  { from: '2022', to: null, role: 'Medicine (MD programme)', org: 'Medical University of Gdańsk', tag: '5th year' },
  { from: '2015', to: '2021', role: 'Pharmacy, MPharm', org: 'Medical University of Gdańsk', tag: 'MPharm' },
  { from: '2011', to: '2016', role: 'Biology, MSc', org: 'University of Gdańsk', tag: 'MSc' },
]

export const skills = [
  { title: 'Clinical trials', items: ['ICH-GCP E6 (R2) and (R3)', 'TMF, CTMS', 'Trial coordination', 'Ethics committee documentation'] },
  { title: 'Medicine and pharmacy', items: ['Pharmacotherapy and counselling', 'Compounded medicines', 'Vaccination (qualifying course)', 'Good Distribution Practice'] },
  { title: 'Science and laboratory', items: ['Medical writing', 'Real-time PCR', 'MIC / MBC / MBEC tests', 'Peptide synthesis'] },
  { title: 'Management', items: ['Budgets and sales targets', 'Client relations', 'Team mentoring', 'MS Project, Visio, Excel'] },
]

export const contact = {
  title: 'Let’s talk',
  accent: 'about working together.', // outlined
  text: 'Do you run a ward, a clinical team or a study and want to talk about working together? Write a few sentences about the team and what you need. I usually reply within a day.',
}

// Evidence: publications and certificates (from the CV)
export const publications = [
  {
    year: '2026',
    title: 'Hybrid mitral-Melody valve implantation as a long-term bridge in a child with critical endocarditis: 8-years survival to definitive procedure',
    venue: 'Author',
    url: TODO, // DOI link once published
  },
  {
    year: '2020',
    title: 'Ultrashort Cationic Lipopeptides: Effect of N-Terminal Amino Acid and Fatty Acid Type on Antimicrobial Activity and Hemolysis',
    venue: 'Molecules, co-author',
    url: TODO,
  },
  {
    year: '2019',
    title: 'Influence of Short Cationic Lipopeptides with Fatty Acids of Different Chain Lengths on Bacterial Biofilms Formed on Polystyrene and Hydrogel Surfaces',
    venue: 'Pharmaceutics, co-author',
    url: TODO,
  },
]

// Talks (from the CV)
export const talks = [
  { year: '2026', title: 'Clinical case presentation', venue: 'Kardioneptunalia, Jastarnia' },
  { year: '2026', title: 'Talk', venue: 'Gdańsk Cardiac Surgery Meeting (Gdańskie Spotkania Kardiochirurgiczne), Gdańsk' },
]

export const certificates = [
  { year: '2026', name: 'ICH E6 (R3) Good Clinical Practice' },
  { year: '2025', name: 'ICH E6 (R2) Good Clinical Practice' },
  { year: '2025', name: 'Vaccination qualifying course' },
  { year: '2021', name: 'Clinical Trials Assistant' },
]

// FAQ: short, specific answers (also used for JSON-LD FAQPage and llms.txt)
export const faq = [
  {
    q: 'Who is Krzysztof Gołacki?',
    a: 'A fifth-year medical student at the Medical University of Gdańsk, with a master’s in pharmacy (Medical University of Gdańsk) and a master’s in biology (University of Gdańsk). His goal is paediatric cardiac surgery. He works as a pharmacist, was a clinical trial coordinator at LabCorp and a medical writer at the Clinical Research Support Centre of the Medical University of Gdańsk. He also builds his own apps for medicine.',
  },
  {
    q: 'Where am I heading and what can I bring to a team?',
    a: 'I want to become a paediatric cardiac surgeon. I bring experience from a paediatric cardiac surgery ward, clinical trial documentation (protocols, abstracts, ethics committee submissions), medical writing and digital tools that take manual work off the team.',
  },
  {
    q: 'What is my clinical trial experience?',
    a: 'At LabCorp (Covance) I co-ran 3 clinical trials in oncology and pulmonology as a Project Coordinator. I hold ICH E6 (R2) and (R3) GCP certificates, work with TMF and CTMS systems, and prepared trial documentation as a medical writer at the Medical University of Gdańsk.',
  },
  {
    q: 'What is GenCode?',
    a: 'GenCode is my web app that turns a genetic test result into a clinical report: ACMG classification with a source for every criterion, a family pedigree and testing plan, PubMed literature, and a plain-language report for the patient. It is a test version, built to support clinicians, not to replace a clinical geneticist.',
  },
  {
    q: 'How can you contact me?',
    a: 'Write to krzysztofgolacki@gmail.com. I usually reply within a day. I am based in Gdańsk, work remotely across Poland, and speak Polish and English (C1).',
  },
]

// SEO
export const seo = {
  title: 'Krzysztof Gołacki | Medical student, future cardiac surgeon',
  description:
    'Fifth-year medical student from Gdańsk, future cardiac surgeon, with master’s degrees in pharmacy and biology. I write clinical trial documentation (GCP) and build tools for doctors.',
  sameAs: [], // e.g. LinkedIn, ORCID, GitHub — full URLs
}
