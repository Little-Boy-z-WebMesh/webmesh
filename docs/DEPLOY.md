# Deploying the four sites

The Inspector is maintained in [webmesh-inspector](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector). This build imports its pinned builder to preserve the four-site workflow. To update Inspector independently, deploy its own repository to the Inspector project with the same configured origins. Update the dependency pin here before the next combined deployment.

Use four Vercel projects. Build locally from the repository root with Node.js 22.16 or newer. Keep the provider stores and secrets separate from Git. No provider account is needed for the local demo.

1. Choose four stable HTTPS origins. Set `HUB_ORIGIN`, `AIR_ORIGIN`, `STAY_ORIGIN` and `INSPECTOR_ORIGIN` in the shell before building. Omit trailing slashes. The defaults in `scripts/build.mjs` point at the live Waymesh projects. Set all four when deploying a fork.
2. Run `npm ci` and `npm run build`. Output directories are `dist/hub`, `dist/air`, `dist/stay` and `dist/inspector`. Each includes its own Vercel configuration. Only air and stay have server functions.
3. Run `vercel link --cwd dist/air` and repeat for the other three directories. Use one project per directory. Use the Other framework preset and allow public production access. Deploy from the output directories, not from the repository root.
4. Connect a dedicated **private** Vercel Blob store to each provider for production. Each project receives its own `BLOB_READ_WRITE_TOKEN`. Generate a high-entropy shared secret with a password manager and set the same `WAYMESH_SIGNING_KEY` as a sensitive production variable on air and stay. Keep both secrets off the Hub and Inspector.
5. Publish the providers followed by the Hub and Inspector using `vercel deploy --prod --cwd dist/air` and the equivalent commands for the remaining directories. Check each alias matches the build origins. If an alias changes, update the origins and rebuild and publish all four sites together.
6. Verify public JSON with a browser, run the official checker on each agent site and verify receipts with the guided flow. The live Playwright suite targets the published Waymesh URLs in `tests/recovery.spec.ts`. Change them to your own before running it against a fork.

The Hub must be able to frame the two configured provider origins. Each provider serves a dedicated `/policy-bridge.html` that permits only the Hub as a frame ancestor and exposes public policy facts. All three main pages keep framing disabled. Rebuild when changing any origin. Run the live assistant tests to catch mismatches in deployed framing policies.

The demo writes small synthetic records to the private stores. Review storage and traffic in the hosting dashboard. Resetting the form leaves existing receipts intact. If you rotate the shared key, existing uncommitted certificates become invalid.
