// Descriptions give the search context. Only links in the current menu can become results.
const Navigation = (() => {
  const descriptions = new Map(Object.entries({
    'service hours': 'Log volunteer hours and community service.',
    'service learning': 'Log volunteer hours and community service.',
    'service learning organizations': 'Browse approved organizations for service projects.',
    dashboard: 'Home page with school news and upcoming events.',
    'student info': 'Profile and contact information.',
    profile: 'Student overview and school information.',
    demographics: 'Personal details, home address and enrollment information.',
    supplemental: 'Additional student information collected by the school.',
    contacts: 'Family and emergency phone numbers.',
    'activities and awards': 'Extracurricular activities, achievements and honors.',
    attendance: 'School absences, late arrivals and days missed.',
    classes: 'Class timetable with teachers, rooms and schedule.',
    'class history': 'Previous classes and past schedules.',
    gradebook: 'Current course grades and missing work.',
    'gradebook summary': 'Current course grades and missing work.',
    'gradebook details': 'Scores, homework assignments and due dates.',
    grades: 'Marks for each reporting period.',
    'report card history': 'Past report cards by term.',
    'graduation status': 'Credits and requirements remaining for a diploma.',
    'standards based progress dashboard': 'Progress toward learning standards and skills.',
    transcripts: 'Academic record of completed courses, grades and credits.',
    'test scores': 'Standardized exam results.',
    medical: 'Health records and medical information.',
    immunizations: 'Vaccination history and required shots.',
    'college entrance requirements': 'University admissions and required courses.',
    'course requests': 'Choose classes for next year.',
    calendar: 'School dates, holidays and events.',
  }));

  const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

  // One insertion, deletion, substitution or adjacent swap. Don't fuzz short prefixes.
  function typo(a, b) {
    if (a.length < 4 || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length !== b.length)
      return a.slice(i + (a.length > b.length)) === b.slice(i + (b.length > a.length));
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  function index(items) {
    const pages = new Map();
    for (const item of items) {
      const name = normalize(item.title);
      const key = item.url || name;
      if (!name || pages.has(key)) continue;
      const description = descriptions.get(name) || '';
      pages.set(key, { ...item, name, description, titleWords: name.split(' '),
        words: normalize(description).split(' ') });
    }
    return [...pages.values()];
  }

  function search(pages, query) {
    const terms = query.split(' ');
    // Keep tiers disjoint. Within a tier prefer more words matched in the title.
    const tier = terms.length + 1;
    function rank(page) {
      if (page.name === query) return 0;
      if (page.name.startsWith(query)) return 1;
      let worst = 2, inDescription = 0;
      for (const term of terms) {
        if (page.titleWords.some(word => word.startsWith(term))) continue;
        if (page.titleWords.some(word => typo(term, word))) {
          worst = Math.max(worst, 3);
          continue;
        }
        inDescription++;
        if (term.length >= 3 && page.words.some(word => word.startsWith(term))) worst = Math.max(worst, 4);
        else if (page.words.some(word => typo(term, word))) worst = 5;
        else return Infinity;
      }
      return worst * tier + inDescription;
    }
    if (!query) return [];
    return pages.map(page => ({ page, rank: rank(page) })).filter(match => Number.isFinite(match.rank))
      .sort((a, b) => a.rank - b.rank || a.page.name.length - b.page.name.length).map(match => match.page);
  }

  return { normalize, index, search, descriptions };
})();

if (typeof module !== 'undefined') module.exports = Navigation;
