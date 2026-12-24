#!/usr/bin/env node
// Validates cv.yaml, then renders everything derived from it:
//   dist/  the published site: both PDFs, the web page per language and its link preview image, Markdown copies, llms.txt
//   out/   the LinkedIn text blocks, never published
// Typst parses the YAML for every output, so there is one parser and no npm dependency.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const SITE = 'https://thibaultyou.github.io/cv/';
const LANGS = ['en', 'fr'];
const MAX_PAGES = 2;
const LINKEDIN_LIMITS = { headline: 220, about: 2600, title: 100, description: 2000 };
// Never published: a phone number, and the terms of a git-ignored list, one regex per line.
// The list stays out of the repository because naming a term here would publish it.
const PRIVATE_TERMS = 'forbidden.local';
const privateTerms = existsSync(PRIVATE_TERMS) ? readFileSync(PRIVATE_TERMS, 'utf8').split('\n').filter(Boolean) : [];
const FORBIDDEN = [/\+33/, /\b0[1-9](?:[ .]?\d{2}){4}\b/, ...privateTerms.map((term) => new RegExp(term, 'i'))];

const LABELS = {
	en: {
		present: 'Present',
		experience: 'Experience',
		openSource: 'Open source',
		skills: 'Skills',
		education: 'Education',
		certifications: 'Certifications',
		languages: 'Languages',
		tech: 'Tech: ',
		pdf: 'PDF',
		otherLanguage: 'Version française',
		months: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
	},
	fr: {
		present: 'présent',
		experience: 'Expérience',
		openSource: 'Open source',
		skills: 'Compétences',
		education: 'Formation',
		certifications: 'Certifications',
		languages: 'Langues',
		tech: 'Tech : ',
		pdf: 'PDF',
		otherLanguage: 'English version',
		months: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
	},
};

const typst = (...args) => execFileSync('typst', args, { encoding: 'utf8' });
const cv = JSON.parse(typst('eval', 'yaml("cv.yaml")'));
const { person } = cv;
const pdfName = (lang) => `thibault-you-cv-${lang}.pdf`;
const previewName = (lang) => `og.${lang}.png`;
const pageUrl = (lang) => (lang === 'en' ? SITE : `${SITE}fr/`);

const date = (value, lang) => {
	if (value === null) return LABELS[lang].present;
	const [year, month] = value.split('-');
	return month ? `${LABELS[lang].months[Number(month) - 1]} ${year}` : year;
};
const period = (item, lang) => `${date(item.start, lang)} – ${date(item.end, lang)}`;
// The long description of a role: LinkedIn, the web page and the Markdown copy share it.
const description = (role, lang) =>
	[
		role.context?.[lang],
		role.linkedin.map((highlight) => `• ${highlight[lang]}`).join('\n'),
		role.tech[lang] && LABELS[lang].tech + role.tech[lang],
	]
		.filter(Boolean)
		.join('\n\n');

// ---------------------------------------------------------------- validation

const errors = [];
const isPair = (node) => typeof node === 'object' && node !== null && ('fr' in node || 'en' in node);
const walk = (node, path) => {
	if (typeof node === 'string') {
		for (const pattern of FORBIDDEN) if (pattern.test(node)) errors.push(`${path}: forbidden term ${pattern}`);
	} else if (Array.isArray(node)) {
		node.forEach((child, index) => walk(child, `${path}[${index}]`));
	} else if (typeof node === 'object' && node !== null) {
		if (isPair(node) && LANGS.some((lang) => typeof node[lang] !== 'string' || !node[lang] !== !node.fr))
			errors.push(`${path}: the fr and en texts must both be set, or both be empty`);
		for (const [key, child] of Object.entries(node)) walk(child, `${path}.${key}`);
	}
};
walk(cv, 'cv');

const dated = [
	...[...cv.experience, ...cv.linkedin_only].flatMap((company) => company.roles.map((role) => [company.company, role])),
	...cv.education.map((school) => [school.school, school]),
	...cv.linkedin_projects.map((project) => [project.name.en, project]),
];
for (const [name, item] of dated) {
	const valid = (value) => /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(value);
	if (!valid(item.start) || (item.end !== null && !valid(item.end))) errors.push(`${name}: dates are YYYY or YYYY-MM`);
	else if (item.end !== null && item.end < item.start) errors.push(`${name}: ends before it starts`);
}

const limit = (name, text, max) => {
	if (text.length > max) errors.push(`${name}: ${text.length} characters, LinkedIn allows ${max}`);
};
for (const lang of LANGS) {
	limit(`headline.${lang}`, person.headline[lang], LINKEDIN_LIMITS.headline);
	limit(`about.${lang}`, person.about[lang], LINKEDIN_LIMITS.about);
	for (const company of [...cv.experience, ...cv.linkedin_only])
		for (const role of company.roles) {
			limit(`${company.company} title.${lang}`, role.title[lang], LINKEDIN_LIMITS.title);
			limit(`${company.company} ${role.title.en} description.${lang}`, description(role, lang), LINKEDIN_LIMITS.description);
		}
	for (const project of cv.linkedin_projects)
		limit(`${project.name.en} description.${lang}`, project.description[lang], LINKEDIN_LIMITS.description);
}

if (errors.length > 0) {
	console.error(errors.map((error) => `✗ ${error}`).join('\n'));
	process.exit(1);
}

// ----------------------------------------------------------------- rendering

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const markdown = (lang) => {
	const labels = LABELS[lang];
	const lines = [
		`# ${person.name}`,
		'',
		`**${person.headline[lang]}**`,
		'',
		[person.location[lang], person.email, ...person.links.map((link) => `[${link.label}](${link.url})`)].join(' · '),
		'',
		`[${labels.pdf}](${SITE}${pdfName(lang)}) · [${labels.otherLanguage}](${SITE}cv.${lang === 'en' ? 'fr' : 'en'}.md)`,
		'',
		person.summary[lang],
		'',
		`## ${labels.experience}`,
	];
	for (const company of cv.experience)
		for (const role of company.roles) {
			lines.push('', `### ${role.title[lang]} · ${company.company}`, '');
			lines.push(`${period(role, lang)} · ${company.location[lang]} · ${company.contract[lang]}`, '');
			if (role.context) lines.push(role.context[lang], '');
			lines.push(...role.linkedin.map((highlight) => `- ${highlight[lang]}`), '', labels.tech + role.tech[lang]);
		}
	lines.push('', `## ${labels.openSource}`, '');
	lines.push(...cv.open_source.map((project) => `- [${project.name}](${project.url}): ${project.description[lang]}`));
	lines.push('', `## ${labels.skills}`, '');
	lines.push(...cv.skills.map((skill) => `- **${skill.label[lang]}**: ${skill.items[lang]}`));
	lines.push('', `## ${labels.education}`, '');
	lines.push(...cv.education.map((school) => `- ${school.degree[lang]}, ${school.school}, ${period(school, lang)}`));
	lines.push('', `## ${labels.certifications}`, '');
	lines.push(...cv.certifications.map((item) => `- ${item.name}, ${item.issuer}, ${item.year}`));
	lines.push('', `## ${labels.languages}`, '');
	lines.push(...cv.languages.map((item) => `- ${item.name[lang]}: ${item.level[lang]}`));
	return `${lines.join('\n')}\n`;
};

const jsonLd = (lang) => ({
	'@context': 'https://schema.org',
	'@type': 'Person',
	name: person.name,
	jobTitle: person.job_title[lang],
	description: person.summary[lang],
	url: pageUrl(lang),
	email: `mailto:${person.email}`,
	address: { '@type': 'PostalAddress', addressLocality: 'Paris', addressCountry: 'FR' },
	sameAs: person.links.map((link) => link.url),
	knowsLanguage: ['fr', 'en'],
	// Split on the commas outside parentheses, so "CI/CD (GitHub Actions, GitLab CI)" stays one entry.
	knowsAbout: cv.skills.flatMap((skill) => skill.items[lang].split(/,\s*(?![^()]*\))/)),
	alumniOf: cv.education.map((school) => ({ '@type': 'CollegeOrUniversity', name: school.school })),
	hasCredential: cv.certifications.map((item) => ({
		'@type': 'EducationalOccupationalCredential',
		name: item.name,
		recognizedBy: { '@type': 'Organization', name: item.issuer },
	})),
});

const STYLE = `
:root { color-scheme: light dark; }
body { margin: 0; font: 17px/1.5 "Latin Modern Roman", "Computer Modern Serif", Georgia, "Times New Roman", serif; }
main { max-width: 50rem; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
header { text-align: center; }
h1 { margin: 0; font-size: 2.4rem; font-weight: 400; font-variant: small-caps; letter-spacing: 0.03em; }
h2 { margin: 2rem 0 0.75rem; padding-bottom: 0.15rem; border-bottom: 1px solid; font-size: 1.15rem; font-weight: 400; font-variant: small-caps; }
h3, h4 { display: flex; justify-content: space-between; gap: 1rem; margin: 1.1rem 0 0; font-size: 1rem; }
h4 { margin-top: 0.4rem; font-weight: 400; font-style: italic; }
h3 span { font-weight: 400; }
p, ul { margin: 0.4rem 0; }
ul { padding-left: 1.3rem; }
a { color: inherit; }
.headline { font-variant: small-caps; }
.tech, .meta { font-size: 0.93rem; opacity: 0.8; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.25rem 1rem; margin: 0; }
dd { margin: 0; }
@media print { main { padding: 0; } .actions { display: none; } }
`;

const html = (lang) => {
	const labels = LABELS[lang];
	const other = lang === 'en' ? 'fr' : 'en';
	const span = (text) => `<span>${escape(text)}</span>`;
	const companies = cv.experience
		.map(
			(company) => `<article>
<h3>${escape(company.company)} ${span(company.location[lang])}</h3>
<p class="meta">${escape(company.contract[lang])}</p>
${company.roles
	.map(
		(role) => `<h4>${escape(role.title[lang])} ${span(period(role, lang))}</h4>
${role.context ? `<p>${escape(role.context[lang])}</p>` : ''}
<ul>
${role.linkedin.map((highlight) => `<li>${escape(highlight[lang])}</li>`).join('\n')}
</ul>
<p class="tech">${escape(labels.tech + role.tech[lang])}</p>`,
	)
	.join('\n')}
</article>`,
		)
		.join('\n');
	return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(`${person.name} – ${person.job_title[lang]}`)}</title>
<meta name="description" content="${escape(person.summary[lang])}">
<link rel="canonical" href="${pageUrl(lang)}">
${LANGS.map((code) => `<link rel="alternate" hreflang="${code}" href="${pageUrl(code)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${SITE}">
<link rel="alternate" type="text/markdown" href="${SITE}cv.${lang}.md">
<link rel="alternate" type="application/pdf" href="${SITE}${pdfName(lang)}">
<meta property="og:type" content="profile">
<meta property="og:title" content="${escape(`${person.name} – ${person.job_title[lang]}`)}">
<meta property="og:description" content="${escape(person.summary[lang])}">
<meta property="og:url" content="${pageUrl(lang)}">
<meta property="og:image" content="${SITE}${previewName(lang)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<script type="application/ld+json">${JSON.stringify(jsonLd(lang)).replace(/</g, '\\u003c')}</script>
<style>${STYLE}</style>
</head>
<body>
<main>
<header>
<h1>${escape(person.name)}</h1>
<p class="headline">${escape(person.headline[lang])}</p>
<p>${[
		escape(person.location[lang]),
		`<a href="mailto:${person.email}">${person.email}</a>`,
		...person.links.map((link) => `<a rel="me" href="${link.url}">${escape(link.label)}</a>`),
	].join(' · ')}</p>
<p class="actions"><a href="${SITE}${pdfName(lang)}">${labels.pdf}</a> · <a href="${SITE}cv.${lang}.md">Markdown</a> · <a hreflang="${other}" href="${pageUrl(other)}">${labels.otherLanguage}</a></p>
</header>
<p>${escape(person.summary[lang])}</p>
<section>
<h2>${labels.experience}</h2>
${companies}
</section>
<section>
<h2>${labels.openSource}</h2>
<ul>
${cv.open_source.map((project) => `<li><a href="${project.url}">${escape(project.name)}</a>: ${escape(project.description[lang])}</li>`).join('\n')}
</ul>
</section>
<section>
<h2>${labels.skills}</h2>
<dl>
${cv.skills.map((skill) => `<dt>${escape(skill.label[lang])}</dt><dd>${escape(skill.items[lang])}</dd>`).join('\n')}
</dl>
</section>
<section>
<h2>${labels.education}</h2>
${cv.education.map((school) => `<h3>${escape(school.school)} ${span(school.location[lang])}</h3>\n<h4>${escape(school.degree[lang])} ${span(period(school, lang))}</h4>`).join('\n')}
</section>
<section>
<h2>${labels.certifications}</h2>
<ul>
${cv.certifications.map((item) => `<li>${escape(`${item.name}, ${item.issuer}, ${item.year}`)}</li>`).join('\n')}
</ul>
</section>
<section>
<h2>${labels.languages}</h2>
<ul>
${cv.languages.map((item) => `<li>${escape(`${item.name[lang]}: ${item.level[lang]}`)}</li>`).join('\n')}
</ul>
</section>
</main>
</body>
</html>
`;
};

const llmsTxt = `# ${person.name}

> ${person.summary.en}

## CV

- [CV in English, Markdown](${SITE}cv.en.md): full experience, skills, education and certifications
- [CV en français, Markdown](${SITE}cv.fr.md): la même chose en français
- [CV in English, PDF](${SITE}${pdfName('en')}): two pages
- [CV en français, PDF](${SITE}${pdfName('fr')}): deux pages

## Profiles

${person.links.map((link) => `- [${link.label}](${link.url})`).join('\n')}
`;

// One block per LinkedIn field, in the order the profile is edited, with each length against its limit.
const linkedin = (lang) => {
	const count = (text, max) => `${text.length}/${max}`;
	const lines = [
		`# LinkedIn, ${lang === 'en' ? 'English (primary profile)' : 'français (profil secondaire)'}`,
		'',
		`## Headline (${count(person.headline[lang], LINKEDIN_LIMITS.headline)})`,
		'',
		person.headline[lang],
		'',
		`## About (${count(person.about[lang], LINKEDIN_LIMITS.about)})`,
		'',
		person.about[lang],
		'',
		'## Experience',
	];
	for (const company of [...cv.experience, ...cv.linkedin_only])
		for (const role of company.roles) {
			const text = description(role, lang);
			lines.push('', `### ${role.title[lang]} · ${company.company}`, '');
			lines.push(`${period(role, lang)} · ${company.location[lang]} · ${company.contract[lang]}`);
			lines.push(`Title ${count(role.title[lang], LINKEDIN_LIMITS.title)}, description ${count(text, LINKEDIN_LIMITS.description)}`, '', text);
		}
	lines.push('', '## Projects');
	for (const project of cv.linkedin_projects)
		lines.push('', `### ${project.name[lang]}`, '', period(project, lang), '', project.description[lang]);
	lines.push('', '## Education', '');
	lines.push(...cv.education.map((school) => `${school.school} · ${school.degree[lang]} · ${period(school, lang)}`));
	if (lang === 'en') {
		const skills = cv.linkedin_skills;
		lines.push('', '## Skills', '', `Remove: ${skills.remove.join(', ')}`, '', `Add: ${skills.add.join(', ')}`, '', `Top five: ${skills.top.join(', ')}`);
	}
	return `${lines.join('\n')}\n`;
};

rmSync('dist', { recursive: true, force: true });
rmSync('out', { recursive: true, force: true });
mkdirSync('dist/fr', { recursive: true });
mkdirSync('out');

for (const lang of LANGS) {
	const input = ['--input', `lang=${lang}`];
	const pages = Number(typst('eval', 'query(<end>).first().location().page()', '--in', 'template.typ', ...input));
	if (pages > MAX_PAGES) {
		console.error(`✗ the ${lang} PDF is ${pages} pages long, the limit is ${MAX_PAGES}`);
		process.exit(1);
	}
	typst('compile', ...input, 'template.typ', `dist/${pdfName(lang)}`);
	typst('compile', ...input, '--ppi', '72', 'og.typ', `dist/${previewName(lang)}`);
	writeFileSync(lang === 'en' ? 'dist/index.html' : 'dist/fr/index.html', html(lang));
	writeFileSync(`dist/cv.${lang}.md`, markdown(lang));
	writeFileSync(`out/linkedin.${lang}.md`, linkedin(lang));
	console.log(`✓ ${lang}: ${pages} pages, about ${person.about[lang].length}/${LINKEDIN_LIMITS.about}`);
}
writeFileSync('dist/llms.txt', llmsTxt);
if (privateTerms.length === 0) console.log(`! ${PRIVATE_TERMS} not found: only the phone number check ran`);
