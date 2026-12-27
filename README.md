# SANGRAH

Offline, single-operator Windows desktop app that replaces paper input registers. Record inputs in one standard form, search them, confirm links between entries, see them on an offline map and print consolidated reports.

- Specs: [docs/](docs/) · Progress: [phases/](phases/README.md) · How each feature works: [dev-notes/](dev-notes/README.md) · UI: [design/](design/)

```bash
npm install
npm run dev          # army edition
npm run dev:police   # police edition
```

Two editions come from this one codebase: what differs lives in `src/army` and `src/police`, everything else is shared. Each has its own installer and its own data folder.

Installation guide: [docs/guide/SANGRAH-Installation-Guide.pdf](docs/guide/SANGRAH-Installation-Guide.pdf). User guide: [docs/guide/SANGRAH-User-Guide.pdf](docs/guide/SANGRAH-User-Guide.pdf) (source: `docs/guide/index.html`). Security review: [docs/SECURITY-REVIEW.md](docs/SECURITY-REVIEW.md).

Police edition: [installation guide](docs/guide/police/SANGRAH-Police-Installation-Guide.pdf), [user guide](docs/guide/police/SANGRAH-Police-User-Guide.pdf), [brochure](docs/guide/police/SANGRAH-Police-Brochure.pdf).

Windows installer: push a tag (`git tag v0.1.0 && git push origin v0.1.0`) or press Run workflow on the "Build Windows installer" action.
