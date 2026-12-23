// PDF template of the CV. Reads cv.yaml and prints the `cv` digest of each role.
// Usage: typst compile --input lang=fr template.typ out.pdf

#let lang = sys.inputs.at("lang", default: "fr")
#let cv = yaml("cv.yaml")
#let t(pair) = pair.at(lang)

#let labels = (
  fr: (
    experience: "Expérience",
    open_source: "Open source",
    skills: "Compétences",
    education: "Formation",
    present: "présent",
    stack: "Stack : ",
    months: ("janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."),
  ),
  en: (
    experience: "Experience",
    open_source: "Open source",
    skills: "Skills",
    education: "Education",
    present: "Present",
    stack: "Stack: ",
    months: ("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"),
  ),
).at(lang)

#let date(value) = {
  if value == none { return labels.present }
  let parts = value.split("-")
  if parts.len() == 1 { value } else { labels.months.at(int(parts.at(1)) - 1) + " " + parts.at(0) }
}
#let period(item) = date(item.start) + " – " + date(item.end)

#let muted = luma(85)
#let indent = 0.9em

#set document(title: cv.person.name + " – CV", author: cv.person.name)
#set page(paper: "a4", margin: (x: 1.6cm, y: 1.2cm))
#set text(font: "New Computer Modern", size: 9.6pt, lang: lang)
#set par(leading: 0.5em, spacing: 0.55em)
#set list(indent: 0.7em, body-indent: 0.5em, spacing: 0.62em, marker: [•])
#show "'": "’"
// The source marks the lead of a digest line as **bold**.
#show regex("\\*\\*[^*]+\\*\\*"): it => strong(it.text.trim("*"))

#let row(left, right) = grid(columns: (1fr, auto), column-gutter: 1em, left, right)
#let rule = line(length: 100%, stroke: 0.4pt)
#let section(title) = block(above: 1.15em, below: 0.65em, sticky: true, stack(
  spacing: 0.28em,
  text(size: 11.5pt, smallcaps(title)),
  rule,
))

// The headline is "title | keyword | keyword": the title leads, the keywords follow on their own line.
#let headline = t(cv.person.headline).split(" | ")
#align(center, stack(
  spacing: 0.7em,
  text(size: 24pt, smallcaps(cv.person.display_name)),
  text(size: 12pt, smallcaps(headline.first())),
  headline.slice(1).join("  ·  "),
  text(fill: muted)[
    #t(cv.person.location) · #link("mailto:" + cv.person.email, cv.person.email)
    #for item in cv.person.links [ · #link(item.url, item.text)]
  ],
))
#v(0.15em)
#rule
#t(cv.person.summary)

#section(labels.experience)
#for company in cv.experience {
  block(above: 1.2em, below: 0.4em, sticky: true, row(
    text(size: 10.6pt, strong(company.company)),
    text(fill: muted, t(company.location)),
  ))
  // The first role sits under its company, the next ones are set apart.
  for (index, role) in company.roles.enumerate() {
    block(breakable: false, above: if index == 0 { 0.4em } else { 0.9em }, stack(
      spacing: 0.5em,
      row(emph(t(role.title)), emph(period(role))),
      list(..role.cv.map(t)),
      pad(left: indent + 0.3em, text(size: 8.6pt, fill: muted, labels.stack + t(role.tech))),
    ))
  }
}

#section(labels.open_source)
#list(..cv.open_source.map(project => [#link(project.url, strong(project.name)) – #t(project.description)]))

#section(labels.skills)
#grid(
  columns: (auto, 1fr),
  column-gutter: 1.1em,
  row-gutter: 0.5em,
  ..cv.skills.map(skill => (strong(t(skill.label)), t(skill.items))).flatten(),
)

#section(labels.education)
#for school in cv.education {
  row(strong(school.school), text(fill: muted, t(school.location)))
  v(-0.2em)
  row(emph(t(school.degree)), emph(period(school)))
}

// build.mjs reads the page this marker lands on to enforce the page limit.
#metadata(none) <end>
