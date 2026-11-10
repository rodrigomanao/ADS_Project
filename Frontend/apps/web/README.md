# Web app (`apps/web`)

Next.js + TypeScript application for passengers and back-office staff. At this stage it is a
minimal skeleton with one page, used to exercise the CI pipeline (build, lint, test, image).

Requires Node.js 22.

## Build, test and run locally

```bash
npm ci --ignore-scripts   # install exactly what package-lock.json pins
npm run lint              # ESLint (Next.js rules); any warning fails
npm run typecheck         # TypeScript, no emit
npm test                  # Vitest + Testing Library
npm run build             # production build (.next/standalone)
npm run dev               # development server on http://localhost:3000
```

## Container

```bash
docker build -t metro-web .
docker run --rm -p 3000:3000 metro-web
```

The image runs the standalone server as the unprivileged `node` user. In CI it is built by
`.github/scripts/build-image.sh` and published from `main` tagged with the commit SHA.
