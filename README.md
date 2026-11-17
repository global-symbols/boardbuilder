# BoardbuilderAngular

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 8.3.4.

# Install
* clone the repository
* install the correct version of node and npm, [matching to the used version of Angular](https://angular.io/guide/versions)
   * it's easy to install and switch node versions [using nvm](https://github.com/nvm-sh/nvm)
   * e.g. `nvm install 14.15.0` or `nvm use 14.15.0`
* run `npm install`
* run `npm run start` (always do `nvm use 14.15.0` before in a new terminal session)

# Authentication (connect with globalsymbols account)
* run the globalsymbols page locally, see [install instructions](https://github.com/global-symbols/globalsymbols-repo), it acts as Authorization Server.
* login with an auto-generated demo admin account at the local globalsymbols page e.g. `admin1@test.com` and `password`.
* go to `http://localhost:3000/oauth/applications`
* click on `New Application` to add the BoardBuilder app and use these properties:
   * Name: `BoardBuilder`
   * Redirect URI: `http://localhost:4200/`
   * Confidential: `no` (untick)
   * Scopes: `openid profile email boardset:read boardset:write offline_access`
* note the shown `UID` after adding the application
* edit file `environment.ts` in this repo and set property `globalSymbolsOauthClientId` to the `UID` shown before.
* Click `Sign In` at Board Builder, browser should redirect to globalsymbols (`http://localhost:3000/`) and ask for permissions to use the account.
* Click `Allow`

## Loading Cell Images
Images must be loaded with the 'origin' header, to ensure responses cached in the browser contain CORS headers.

To do this, ensure <img> tags have the crossorigin="" attribute. 


## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The app will automatically reload if you change any of the source files.

## Deployment

The app is a static Angular build. GitHub Actions compile it onto a `build` branch (each build commit says `deploy: <source sha>`); the host serves that checkout over nginx.

Deploy with the guided script. It is menu-driven, like `script/gs-deploy` in the Rails repo:

```bash
script/bb-deploy
```

| Action | What it does |
|--------|--------------|
| **pre-prod** | Checks `master` is clean and pushed, waits for the build, fast-forwards the pre-prod box to that build, smoke-checks `app.gs-test.co.uk` |
| **production** | Publicises (merges internal `master` into public `global-symbols/boardbuilder`), waits for the public build, asks you to type `pub` before publishing and `prod` before updating the live box, then smoke-checks `app.globalsymbols.com` |
| **refresh** | Updates the GS Tracker Releases page only (no deploy) |
| **status** | Read-only: what each box is serving and what is waiting |

Rules: deploys go from a clean `master` that is pushed to `origin`. No dirty deploys.

### Release tracking (GS Tracker)

After each deploy the script tells [GS Tracker](https://tracker.globalsymbols.com/releases) which commits are on pre-prod and which are on production, so stakeholders can see what is waiting for a production deploy. It compares the two with `git log` and sends the lists over SSH to `scripts/release-log` on the tracker box. Commit subjects are what stakeholders read, so keep them plain.

It never fails a deploy. If the tracker cannot be reached you get a `WARN`; run **refresh** later. Also run **refresh** after any deploy done by hand. `GS_TRACKER=off` skips it.

### What the script needs

- SSH aliases `global-symbols-ec2-test-t4` (pre-prod and tracker) and `global-symbols-ec2-m7` (production) in `~/.ssh/config`.
- For production and tracking: a checkout of the public repo at `~/Projects/deploy-public-gs/boardbuilder` (or `BOARD_BUILDER_PUBLIC_REPO`), with remotes `origin` → `global-symbols/boardbuilder` and `internal` → `global-symbols/boardbuilder-internal`.

### By hand (what the script automates)

**Pre-prod (`app.gs-test.co.uk`).** Push to `master` on `boardbuilder-internal`. Workflow **Deploy Pre-prod to Build Branch** builds `--configuration=preprod` onto `build`. Then on the pre-prod host:

```bash
cd /var/www/boardbuilder-internal
git pull --ff-only
```

**Production (`app.globalsymbols.com`).** Merge internal `master` into public `global-symbols/boardbuilder`. Workflow **Deploy Production to Build Branch** (public repo only) builds `--configuration=production` onto `build`. Then on the production host (the checkout belongs to `www-data`):

```bash
cd /var/www/boardbuilder
sudo -u www-data git pull --ff-only
```

## Adding a new Locale
Several steps are required to add a new translation.

In this example, we are adding the 'fr' language.
### 1. In Weblate
1. Create the new translation and translate some strings.
2. `git push` the changes to the project repo.
### 2. In the BoardBuilder app
1. `git pull` to load the translation file made by Weblate.
2. Add the `fr` locale to `availableLocales()` in the `LocaleService`.
3. Add the locale and link the translation file in `angular.json > projects.i18n.locales`.
4. Rebuild so the locale folder is included in `dist/` (the host serves `/en`, `/fr`, …).

### 3. In Doorkeeper configuration on globalsymbols.com
1. Add two locale-specific URLs to the list of [allowed callback URLs in Doorkeeper](https://globalsymbols.com/oauth/applications/1).
   * `https://app.globalsymbols.com/fr`
   * `https://app.globalsymbols.com/fr/silent-refresh.html`
  

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory. Use the `--prod` flag for a production build.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via [Protractor](http://www.protractortest.org/).

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI README](https://github.com/angular/angular-cli/blob/master/README.md).
