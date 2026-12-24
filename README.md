# cv

My CV as code: one YAML source, rendered to two PDFs, a web page and a Markdown copy, in French and in English.

- Web page: <https://thibaultyou.github.io/cv/> ([français](https://thibaultyou.github.io/cv/fr/))
- PDF: [English](https://thibaultyou.github.io/cv/thibault-you-cv-en.pdf), [français](https://thibaultyou.github.io/cv/thibault-you-cv-fr.pdf)
- Markdown, for agents: [English](https://thibaultyou.github.io/cv/cv.en.md), [français](https://thibaultyou.github.io/cv/cv.fr.md), [llms.txt](https://thibaultyou.github.io/cv/llms.txt)

## How it works

| File | Role |
|---|---|
| `cv.yaml` | The single source. Every text is a `{fr, en}` pair. Per role, `cv` is what the PDF prints and `linkedin` is the long form. |
| `template.typ` | The [Typst](https://typst.app) template of the PDF, set in New Computer Modern. |
| `og.typ` | The template of the link preview image of the page, 1200 x 630 px. |
| `build.mjs` | Validates the source, then renders `dist/` (the published site) and `out/` (the LinkedIn text blocks, never published). |
| `.github/workflows/pages.yml` | Builds and deploys `dist/` to GitHub Pages on every push to `main`. |

Typst parses the YAML for every output, so the build needs Typst and Node.js and no npm dependency.

## Build

```bash
brew install typst
node build.mjs
```

The build fails, and nothing is published, when:

- a text has one language and not the other;
- a PDF is longer than two pages;
- a text holds a phone number, or a term of `forbidden.local`, a git-ignored list of one regex per line that only exists on my machine;
- a date is malformed, or a role ends before it starts;
- a LinkedIn field is longer than LinkedIn allows.
