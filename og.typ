// Link preview image of the site (og:image), 1200 x 630 px at 72 ppi. Reads cv.yaml.
// Usage: typst compile --input lang=fr --ppi 72 og.typ og.png

#let lang = sys.inputs.at("lang", default: "en")
#let cv = yaml("cv.yaml")
// The headline is "title | keyword | keyword": the title leads, the keywords follow.
#let headline = cv.person.headline.at(lang).split(" | ")

#set page(width: 1200pt, height: 630pt, margin: 70pt, fill: rgb("#101318"))
#set text(font: "New Computer Modern", fill: rgb("#f2efe8"), lang: lang)

#align(center + horizon, stack(
  spacing: 36pt,
  text(size: 92pt, smallcaps(cv.person.display_name)),
  text(size: 48pt, headline.first()),
  line(length: 560pt, stroke: 1.2pt + rgb("#8a8f98")),
  text(size: 31pt, fill: rgb("#d5d1c8"), headline.slice(1, 3).join("  ·  ")),
  text(size: 31pt, fill: rgb("#d5d1c8"), headline.slice(3).join("  ·  ")),
))
