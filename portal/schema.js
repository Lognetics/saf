/* What can be edited, in plain words. Each block edits one variable of the site's content (see saf/data.py).
   Anything not listed here still appears under "Everything else", so nothing is out of reach. */

const T   = (k, l, o) => Object.assign({ k, l, t: 'text' }, o);
const LG  = (k, l, o) => Object.assign({ k, l, t: 'long' }, o);
const STR = (k, l, o) => Object.assign({ k, l, t: 'strings' }, o);
const IMG = (k, l, o) => Object.assign({ k, l, t: 'image' }, o);
const URLF = (k, l, o) => Object.assign({ k, l, t: 'url' }, o);
const SEL = (k, l, options, o) => Object.assign({ k, l, t: 'select', options }, o);
const NUM = (k, l, o) => Object.assign({ k, l, t: 'number' }, o);
const DATE = (k, l, o) => Object.assign({ k, l, t: 'date' }, o);
const FILE = (k, l, o) => Object.assign({ k, l, t: 'file' }, o);
const PHOTO = (k, l, o) => Object.assign({ k, l, t: 'photo' }, o);
const YT = (k, l, o) => Object.assign({ k, l, t: 'youtube' }, o);
const COLOR = (k, l, o) => Object.assign({ k, l, t: 'color' }, o);
const PHOTOKEY = (k, l, o) => Object.assign({ k, l, t: 'photokey' }, o);
const LINK = (k, l, o) => Object.assign({ k, l, t: 'link' }, o);
const MULTI = (k, l, options, o) => Object.assign({ k, l, t: 'multiselect', options }, o);
const RECS = (k, l, fields, o) => Object.assign({ k, l, t: 'records', fields }, o);
const ROWS = (k, l, cols, o) => Object.assign({ k, l, t: 'rows', cols }, o);
const OBJ = (k, l, fields, o) => Object.assign({ k, l, t: 'object', fields }, o);

const pillarOpts = () => (getVar('PILLARS') || []).map(p => [p.slug, p.name]);
const pillarOptsNone = () => [['', '(none)']].concat(pillarOpts());
const partnerCatOpts = () => (getVar('PARTNER_CATEGORIES') || []).map(c => [c[0], c[1]]);
const programmeOpts = () => (getVar('PROGRAMMES') || []).map(p => [p.slug, p.short_name || p.name]);
const ICONS = ['facebook', 'linkedin', 'instagram', 'youtube', 'tiktok'].map(x => [x, x]);

const SECTIONS = [
  { id: 'people', icon: 'users', title: 'People', desc: 'Board, advisers and the executive team. Each person gets a card on the Leadership page and a full biography page.',
    blocks: [
      { v: 'BOARD', title: 'Board of Trustees and advisers', hint: 'Choose "Board of Trustees" or "Adviser to the Board" for each person.',
        def: RECS('', '', [
          T('name', 'Full name'), T('role', 'Role or title'), T('credentials', 'Qualifications (one line)'),
          IMG('photo', 'Photograph', { square: true, hint: 'A head-and-shoulders portrait works best. It is cropped square.' }),
          SEL('group', 'Group', [['board', 'Board of Trustees'], ['adviser', 'Adviser to the Board']]),
          LG('summary', 'Short summary (shown on the card)'), STR('bio', 'Biography (one paragraph per box)'),
          LG('remit', 'Remit at the Foundation')
        ], { itemTitle: 'name', slugFrom: 'name', view: { sub: 'role', img: 'photo', imgDefault: r => '/assets/img/people/' + r.slug + '.jpg', person: true }, add: { slug: '', name: '', role: '', credentials: '', summary: '', bio: [''], remit: '', group: 'adviser', photo: '' }, addLabel: 'Add a person' }) },
      { v: 'EXECUTIVE', title: 'Executive team',
        def: RECS('', '', [
          T('name', 'Full name'), T('role', 'Role or title'), T('credentials', 'Qualifications (one line)'),
          IMG('photo', 'Photograph', { square: true }),
          LG('summary', 'Short summary (shown on the card)'), STR('bio', 'Biography (one paragraph per box)'),
          LG('remit', 'Remit at the Foundation')
        ], { itemTitle: 'name', slugFrom: 'name', view: { sub: 'role', img: 'photo', imgDefault: r => '/assets/img/people/' + r.slug + '.jpg', person: true }, add: { slug: '', name: '', role: '', credentials: '', summary: '', bio: [''], remit: '', group: 'executive', photo: '' }, addLabel: 'Add a team member' }) },
      { v: 'GOVERNANCE_BODIES', title: 'How decisions are made', def: ROWS('', '', [T(0, 'Body'), LG(1, 'Responsibility')], { addLabel: 'Add a row' }) },
    ] },

  { id: 'partners', icon: 'handshake', title: 'Partners', desc: 'Organisations you deliver alongside. Upload a logo only once the partner has given written permission.',
    blocks: [
      { v: 'PARTNERS', title: 'Partner organisations',
        def: RECS('', '', [
          T('name', 'Name'), SEL('category', 'Group', partnerCatOpts), NUM('order', 'Order within the group'),
          LG('description', 'Description'), URLF('url', 'Website (optional)'),
          IMG('logo', 'Logo', { logoFlag: 'logo_permission', hint: 'Shown only if you have the partner\'s written permission.' }),
          MULTI('programmes', 'Works with us on', programmeOpts)
        ], { itemTitle: 'name', slugFrom: 'name', view: { sub: 'description', img: 'logo', logo: true, imgDefault: r => r.logo ? '/assets/img/partners/' + r.logo : '' }, add: { slug: '', name: '', category: 'community-outreach', order: 9, description: '', programmes: [], logo_permission: null, logo: null, url: null }, addLabel: 'Add a partner' }) },
      { v: 'PARTNER_CATEGORIES', title: 'Partner groups (headings)', def: ROWS('', '', [T(0, 'Group id (do not change)', { readonly: true }), T(1, 'Heading'), LG(2, 'Introduction')], { fixed: true }) },
      { v: 'PARTNERS_INTRO', title: 'Page introduction', def: LG('', '') },
      { v: 'PARTNER_CTA', title: 'Call to action at the foot of the page', def: OBJ('', '', [T('heading', 'Heading'), LG('body', 'Text'), T('button', 'Button label')]) },
      { v: 'PARTNERSHIPS_PURSUED', title: 'Partnerships we are pursuing', def: STR('', '') },
      { v: 'WHAT_WE_OFFER_PARTNERS', title: 'What we offer a partner', def: STR('', '') },
    ] },

  { id: 'news', icon: 'news', title: 'News', desc: 'News posts. Each one gets its own page, listed newest first.',
    blocks: [
      { v: 'NEWS', title: 'News posts',
        def: RECS('', '', [
          T('title', 'Headline'), T('date_display', 'Date as shown (for example "August 2026")'), DATE('date_iso', 'Date (for ordering and search engines)'),
          T('category', 'Category (for example Foundation news, Outreach)'), SEL('pillar', 'Pillar (optional)', pillarOptsNone),
          PHOTO('@NEWS_PHOTOS', 'Photograph'), LG('excerpt', 'Short summary'), STR('body', 'Article text (one paragraph per box)')
        ], { itemTitle: 'title', slugFrom: 'title', view: { sub: 'date_display', photoMap: 'NEWS_PHOTOS' }, add: { slug: '', title: '', date_iso: '', date_display: '', category: 'Foundation news', pillar: null, excerpt: '', body: [''] }, addLabel: 'Add a news post', sortHint: 'Newest first: put new posts at the top.' }) },
    ] },

  { id: 'stories', icon: 'play', title: 'Stories and videos', desc: 'Films and stories from the field, the documentary on the home page, and the founder\'s film.',
    blocks: [
      { v: 'EXTERNAL_STORIES', title: 'Video stories (YouTube)', hint: 'Paste the YouTube link. The picture is fetched automatically. Vertical Shorts and normal videos both work.',
        def: RECS('', '', [
          YT('url', 'YouTube link'), T('title', 'Title'), LG('excerpt', 'Description'),
          IMG('thumb', 'Custom picture (optional)', { hint: 'Leave empty to use YouTube\'s own picture.' })
        ], { itemTitle: 'title', view: { sub: 'excerpt', ytThumb: true }, add: { title: '', platform: 'YouTube', youtube_id: '', url: '', excerpt: '' }, addLabel: 'Add a video story' }) },
      { v: 'DOCUMENTARY', title: 'Documentary (home page)', def: OBJ('', '', [YT('url', 'YouTube link'), T('title', 'Title'), LG('blurb', 'Short description'), IMG('thumb', 'Custom picture (optional)')]) },
      { v: 'FOUNDER_VIDEO', title: 'Founder\'s film (founder biography page)', def: OBJ('', '', [YT('url', 'YouTube link'), T('title', 'Title')]) },
      { v: 'STORIES', title: 'Written stories',
        def: RECS('', '', [
          T('title', 'Title'), T('date_display', 'Date as shown'), DATE('date_iso', 'Date'), SEL('pillar', 'Pillar', pillarOptsNone),
          PHOTO('@STORY_PHOTOS', 'Photograph'), LG('excerpt', 'Short summary'), STR('body', 'Story text (one paragraph per box)')
        ], { itemTitle: 'title', slugFrom: 'title', view: { sub: 'date_display', photoMap: 'STORY_PHOTOS' }, add: { slug: '', title: '', format: 'Written', pillar: null, date_display: '', date_iso: '', excerpt: '', body: [''] }, addLabel: 'Add a written story' }) },
      { v: 'STORIES_NOTE', title: 'Note at the top of the Stories page', def: LG('', '') },
    ] },

  { id: 'projects', icon: 'chart', title: 'Projects and figures', desc: 'The project record and the headline figures.',
    blocks: [
      { v: 'PROJECTS', title: 'Projects delivered',
        def: ROWS('', '', [T(0, 'Year'), T(1, 'Project'), T(2, 'Partner'), T(3, 'Type'), LG(4, 'What was delivered'), T(5, 'Location'), SEL(6, 'Pillar', pillarOpts)], { itemTitle: 1, add: ['2026', '', '', '', '', '', 'education-skills'], addLabel: 'Add a project', sortHint: 'Oldest first: new projects go at the bottom.' }) },
      { v: 'GLANCE_STATS', title: 'Headline figures', def: RECS('', '', [T('figure', 'Figure'), T('label', 'Label'), T('sub', 'Small print')], { itemTitle: 'label', add: { figure: '', label: '', sub: '' } }) },
      { v: 'TRACK_RECORD_NOTE', title: 'How to read this record', def: LG('', '') },
    ] },

  { id: 'programmes', icon: 'book', title: 'Programmes and pillars', desc: 'The three pillars and twelve programmes. Their structure is fixed, but every word and picture can be changed.',
    blocks: [
      { v: 'PILLARS', title: 'Pillars',
        def: RECS('', '', [T('name', 'Name'), T('motto', 'Motto'), LG('lede', 'Short description'), STR('intro', 'Introduction (one paragraph per box)'), PHOTO('@PILLAR_PHOTOS', 'Photograph')], { itemTitle: 'name', fixed: true }) },
      { v: 'PROGRAMMES', title: 'Programmes',
        def: RECS('', '', [
          T('name', 'Full name'), T('short_name', 'Short name'), T('public_name', 'Known publicly as (optional)'), T('flagship', 'Flagship label (optional)'),
          LG('one_line', 'One-line description'), PHOTO('@PROGRAMME_PHOTOS', 'Photograph'),
          STR('what_it_does', 'What it does'), STR('who_for', 'Who it is for'), LG('success', 'What success looks like'),
          LG('where', 'Where it operates'), LG('delivery', 'How it is delivered'),
          ROWS('extra', 'Extra sections', [T(0, 'Heading'), STR(1, 'Paragraphs')], { addLabel: 'Add a section' }),
          LG('support_line', 'Line next to the Donate button'), MULTI('partners', 'Delivery partners', () => (getVar('PARTNERS') || []).map(p => [p.slug, p.name]))
        ], { itemTitle: 'name', fixed: true }) },
      { v: 'CROSS_CUTTING', title: 'Safeguarding band', def: OBJ('', '', [T('name', 'Name'), LG('lede', 'Description')]) },
      { v: 'THEORY_OF_CHANGE', title: 'Theory of change', def: ROWS('', '', [T(0, 'Stage'), STR(1, 'Items')], { fixed: true }) },
      { v: 'TOC_ASSUMPTIONS', title: 'Assumptions we test', def: ROWS('', '', [T(0, 'Assumption'), LG(1, 'How we test it')], { addLabel: 'Add an assumption' }) },
      { v: 'PROGRAMME_PRELAUNCH', title: 'What each programme needs before launch', def: ROWS('', '', [T(0, 'Condition'), LG(1, 'Explanation')], { fixed: true }) },
    ] },

  { id: 'about', icon: 'info', title: 'About the Foundation', desc: 'Vision, mission, values and our story.',
    blocks: [
      { v: 'VISION', title: 'Vision', def: LG('', '') },
      { v: 'MISSION', title: 'Mission', def: LG('', '') },
      { v: 'VALUES', title: 'Core values', def: ROWS('', '', [T(0, 'Value'), LG(1, 'What it means')], { addLabel: 'Add a value' }) },
      { v: 'TIMELINE', title: 'Our story: milestones', def: ROWS('', '', [T(0, 'Year'), T(1, 'Title'), LG(2, 'Description')], { itemTitle: 1, addLabel: 'Add a milestone', sortHint: 'Oldest first.' }) },
      { v: 'OPERATING_PRINCIPLES', title: 'How we work', def: ROWS('', '', [T(0, 'Principle'), LG(1, 'Explanation')], { addLabel: 'Add a principle' }) },
    ] },

  { id: 'serve', icon: 'map', title: 'Who we serve and impact', desc: 'The people we serve, displacement figures and how we measure impact.',
    blocks: [
      { v: 'BENEFICIARY_GROUPS', title: 'Groups we serve', def: ROWS('', '', [T(0, 'Group'), LG(1, 'Definition'), T(2, 'Main programmes')], { addLabel: 'Add a group' }) },
      { v: 'NEED_STATS', title: 'Displacement figures', def: RECS('', '', [T('figure', 'Figure'), T('label', 'Label'), T('sub', 'Source line')], { itemTitle: 'label', add: { figure: '', icon: 'people', label: '', sub: '' } }) },
      { v: 'NEED_SOURCE', title: 'Sources for the figures', def: LG('', '') },
      { v: 'NEED_IMPLICATIONS', title: 'What the figures mean for our work', def: ROWS('', '', [LG(0, 'The finding'), LG(1, 'What it means for how we work')], { addLabel: 'Add a row' }) },
      { v: 'BEHIND_THE_FIGURES', title: 'Behind the figures', def: STR('', '') },
      { v: 'SELECTION_STEPS', title: 'How we select', def: ROWS('', '', [T(0, 'Step'), LG(1, 'Explanation')], { addLabel: 'Add a step' }) },
      { v: 'CONDUCT_COMMITMENT', title: 'Commitment on conduct', def: LG('', '') },
      { v: 'FOOTPRINT_NOTE', title: 'Where we work (text beside the map)', def: STR('', '') },
      { v: 'MEASUREMENT_NOTE', title: 'A note on measurement', def: STR('', '') },
      { v: 'MEL_POSITION', title: 'Our current position on measurement', def: LG('', '') },
      { v: 'INDICATORS', title: 'Indicators by pillar', def: ROWS('', '', [T(0, 'Pillar'), LG(1, 'Output: what we did'), LG(2, 'Outcome: what changed')], { addLabel: 'Add a row' }) },
    ] },

  { id: 'involve', icon: 'heart', title: 'Get involved', desc: 'The four ways to help, volunteer roles and ambassadors.',
    blocks: [
      { v: 'GET_INVOLVED', title: 'The four routes',
        def: RECS('', '', [T('title', 'Title'), LG('teaser', 'One-line teaser (home page)'), LG('summary', 'Summary'), LG('detail', 'More detail'), T('cta', 'Button label'), PHOTO('@GET_INVOLVED_PHOTOS', 'Photograph')], { itemTitle: 'title', fixed: true }) },
      { v: 'VOLUNTEER_ROLES', title: 'Volunteer roles', def: ROWS('', '', [T(0, 'Role'), LG(1, 'Description')], { addLabel: 'Add a role' }) },
      { v: 'VOLUNTEER_VETTING', title: 'Volunteer vetting note', def: LG('', '') },
      { v: 'AMBASSADOR_WHAT', title: 'What an ambassador does', def: STR('', '') },
    ] },

  { id: 'contact', icon: 'phone', title: 'Contact and social links', desc: 'Phone, email, address, opening hours and social media. These appear in the header, footer, Contact page and search results.',
    blocks: [
      { v: 'SITE', title: 'Contact details',
        def: OBJ('', '', [
          T('phone', 'Phone number'), T('email', 'Email address'), T('hours', 'Opening hours'),
          STR('address_lines', 'Address (one line per box)'), T('address_one_line', 'Address on one line'),
          T('tagline', 'Tagline'), LG('descriptor', 'Short description of the Foundation'), T('reg_number', 'Registration number'),
          RECS('social', 'Social media', [T('name', 'Name'), T('handle', 'Handle'), URLF('url', 'Link'), SEL('icon', 'Icon', ICONS)], { itemTitle: 'name', add: { name: '', handle: '', url: '', icon: 'facebook' }, addLabel: 'Add a social link' })
        ]) },
    ] },

  { id: 'donate', icon: 'card', title: 'Donations', desc: 'Quick-pick amounts, where a gift can be directed, and bank details.',
    blocks: [
      { v: 'DONATION_TIERS', title: 'Quick-pick amounts', hint: 'Donors can also type any amount. These are shortcuts.',
        def: RECS('', '', [NUM('amount', 'Amount in naira (a number)'), T('label', 'Label as shown (for example ₦5,000)'), LG('funds', 'What it pays for')], { itemTitle: 'label', add: { amount: 1000, label: '₦1,000', funds: '' }, addLabel: 'Add an amount' }) },
      { v: 'DONATION_DESIGNATIONS', title: 'Where a gift can be directed', hint: 'The first box is an id (leave it as it is for existing rows).', def: ROWS('', '', [T(0, 'Id'), T(1, 'Label')], { itemTitle: 1, addLabel: 'Add an option' }) },
      { v: 'BANK_TRANSFER', title: 'Nigerian naira account', def: OBJ('', '', [T('bank', 'Bank'), T('account_name', 'Account name'), T('account_number', 'Account number'), LG('reference', 'Reference instructions')]) },
      { v: 'FOREIGN_ACCOUNTS', title: 'Foreign currency accounts', def: { t: 'objmap', fields: [T('bank', 'Bank'), T('account_name', 'Account name'), T('account_number', 'Account number')] } },
    ] },

  { id: 'newpages', icon: 'layout', title: 'New pages', desc: 'Create extra pages (an annual report, a campaign, a event) with a picture, text, photos, a video and a button. Add them to the menu under "Menu and footer".',
    blocks: [
      { v: 'CUSTOM_PAGES', title: 'Pages you have created', hint: 'The page address is made from the title. Example: "Annual report 2026" becomes /annual-report-2026/.',
        def: RECS('', '', [
          T('title', 'Page title'), T('eyebrow', 'Small label above the title (optional)'), LG('lede', 'Introduction under the title'),
          LG('description', 'Description for Google (about 150 characters)'), PHOTOKEY('hero', 'Banner photograph'),
          RECS('sections', 'Sections', [
            T('heading', 'Heading'), STR('body', 'Text (one paragraph per box)'), PHOTOKEY('photo', 'Photograph (optional)'),
            SEL('layout', 'Photograph position', [['text-left', 'Text on the left, photograph on the right'], ['text-right', 'Photograph on the left, text on the right']]),
            URLF('video', 'YouTube video (optional)'), T('button_label', 'Button label (optional)'), LINK('button_url', 'Button goes to'),
            SEL('style', 'Background', [['plain', 'White'], ['tinted', 'Light grey-blue'], ['navy', 'Dark blue']])
          ], { itemTitle: 'heading', add: { heading: '', body: [''], photo: '', layout: 'text-left', video: '', button_label: '', button_url: '', style: 'plain' }, addLabel: 'Add a section' })
        ], { itemTitle: 'title', slugFrom: 'title', view: { sub: 'slug', page: true }, add: { slug: '', title: '', eyebrow: '', lede: '', description: '', hero: '', sections: [] }, addLabel: 'Create a page' }) },
    ] },

  { id: 'menu', icon: 'menu2', title: 'Menu and footer', desc: 'The main menu at the top of every page, and the links in the footer.',
    blocks: [
      { v: 'NAV', title: 'Main menu', hint: 'Each item can have a drop-down list underneath. Addresses start with / for pages on this site (for example /donate/).',
        def: RECS('', '', [
          T('label', 'Menu label'), LINK('url', 'Goes to'),
          RECS('children', 'Drop-down items', [T('label', 'Label'), LINK('url', 'Goes to'), T('desc', 'Small description')], { itemTitle: 'label', add: { label: '', url: '/', desc: '' }, addLabel: 'Add a drop-down item' })
        ], { itemTitle: 'label', add: { label: '', url: '/', children: [] }, addLabel: 'Add a menu item' }) },
      { v: 'ACCOUNTABILITY_LINKS', title: 'Footer: Accountability column', def: ROWS('', '', [T(0, 'Label'), LINK(1, 'Goes to')], { itemTitle: 0, addLabel: 'Add a link' }) },
      { v: 'FOOTER_UTILITY', title: 'Footer: small links along the bottom', def: ROWS('', '', [T(0, 'Label'), LINK(1, 'Goes to')], { itemTitle: 0, addLabel: 'Add a link' }) },
    ] },

  { id: 'look', icon: 'palette', title: 'Look and feel', desc: 'The logo and brand colours used across the whole site.',
    blocks: [
      { v: 'BRAND', title: 'Logo', hint: 'Upload a PNG with a transparent or white background, ideally square-ish and at least 600 pixels wide. It replaces the logo in the header, footer and browser tab.', def: OBJ('', '', [IMG('logo', 'Site logo', { logo: true })]) },
      { v: 'THEME', title: 'Brand colours', hint: 'Change with care: keep the colours dark enough that white text stays easy to read.', def: OBJ('', '', [COLOR('navy', 'Dark blue (headings, footer, banners)'), COLOR('blue', 'Blue (links, highlights)'), COLOR('orange', 'Orange (Donate button and accents)')]) },
    ] },

  { id: 'accountability', icon: 'shield', title: 'Governance, policies and reports', desc: 'Policies and publications (upload a PDF to replace or add one), governance and risk.',
    blocks: [
      { v: 'POLICIES', title: 'Policies',
        def: RECS('', '', [T('num', 'Number'), T('title', 'Title'), T('subtitle', 'Subtitle'), T('status', 'Status'), FILE('file', 'PDF document'), LG('summary', 'Summary'), T('category', 'Category')], { itemTitle: 'title', add: { num: '', slug: '', title: '', subtitle: '', status: '', file: '', summary: '', category: 'Policy' }, slugFrom: 'title', addLabel: 'Add a policy' }) },
      { v: 'POLICIES_IN_DEVELOPMENT', title: 'Policies in development', def: ROWS('', '', [T(0, 'Policy'), T(1, 'Status'), LG(2, 'Purpose')], { addLabel: 'Add a row' }) },
      { v: 'PUBLICATIONS', title: 'Publications',
        def: RECS('', '', [T('title', 'Title'), T('category', 'Category'), T('date', 'Date'), T('pages', 'Length (for example 29 pages)'), FILE('file', 'PDF document'), LG('summary', 'Summary')], { itemTitle: 'title', add: { title: '', category: 'Corporate', date: '', file: '', summary: '', pages: '' }, addLabel: 'Add a publication' }) },
      { v: 'PUBLICATIONS_PENDING', title: 'Not yet published', def: ROWS('', '', [T(0, 'Publication'), T(1, 'When')], { addLabel: 'Add a row' }) },
      { v: 'GOVERNANCE_COMMITMENTS', title: 'Governance commitments', def: ROWS('', '', [T(0, 'Commitment'), T(1, 'Status')], { addLabel: 'Add a row' }) },
      { v: 'GOVERNANCE_CANDOUR', title: 'Governance statement', def: LG('', '') },
      { v: 'FINANCIAL_CONTROLS', title: 'Financial controls', def: ROWS('', '', [T(0, 'Control'), LG(1, 'How it works')], { addLabel: 'Add a control' }) },
      { v: 'FINANCIAL_CANDOUR', title: 'Financial statement', def: LG('', '') },
      { v: 'RISKS', title: 'Risk register', def: ROWS('', '', [T(0, 'Risk'), LG(1, 'Exposure'), LG(2, 'Mitigation')], { itemTitle: 0, addLabel: 'Add a risk' }) },
      { v: 'ROADMAP', title: 'Roadmap', def: ROWS('', '', [T(0, 'Phase'), T(1, 'Period'), STR(2, 'Actions'), LG(3, 'Test of completion')], { fixed: true }) },
      { v: 'BENCHMARK_NOTE', title: 'Benchmark note', def: LG('', '') },
      { v: 'SAFEGUARDING_COMMITMENT', title: 'Safeguarding commitment', def: LG('', '') },
      { v: 'SAFEGUARDING_CONTROLS', title: 'Safeguarding controls', def: ROWS('', '', [T(0, 'Control'), LG(1, 'Requirement')], { addLabel: 'Add a control' }) },
      { v: 'COMPLAINTS_STEPS', title: 'What happens when someone raises a concern', def: ROWS('', '', [T(0, 'Step'), LG(1, 'Explanation')], { addLabel: 'Add a step' }) },
      { v: 'COMPLAINTS_PROTECTION', title: 'Protection for people who raise a concern', def: LG('', '') },
      { v: 'PHOTO_CREDIT', title: 'Photography credit', def: T('', '') },
    ] },
];

/* Variables with no explicit block above are offered under "Everything else" using their shape. */
