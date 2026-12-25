# Volta Classes

Tuition app for Volta Classes: one installable web app with a tutor view, a parent view and a student view.

## What is where
| Path | What it is |
|---|---|
| `app/` | The app itself (HTML, JavaScript, icons, service worker). Hosted on Firebase Hosting. |
| `app/config.js` | Public Firebase settings and the tutor's email. No secrets. |
| `firestore.rules` | Security rules: who can read and change what. |
| `scheduler/` | Job that GitHub runs every 5 minutes: class and test reminders, push notifications, six weeks of sessions. |
| `.github/workflows/` | `reminders.yml` (every 5 min), `deploy.yml` (publishes the app when code changes). |
| `SETUP.md` | One-time setup steps. |

Backups live in a separate **private** repository (`volta-backups`).

## How data is protected
- **Sign-in:** only Google accounts. The tutor is recognised by a verified email.
- **Parents:** they see only the child whose record lists their email, which only the tutor can add.
- **Students:** they link their own login with a one-time code that their parent creates, which expires in 15 minutes.
- **Fees:** fee records and fee messages can be read by parents and the tutor only, never by students.
- **Rules run on Google's servers.** Editing the app's code in a browser does not get around them.
- **Leaderboard:** only students whose parents opted in. Opting out removes the name at once.
- **Answer keys:** the links cannot be read before the test ends.
- **Backups:** every night, encrypted with a passphrase only you hold, in a private repository.
- **Secrets:** the service-account key lives only in GitHub encrypted secrets, and the jobs never print student data.

## Demo mode
Open the app with `?demo` at the end of the address, or before `config.js` is filled in, to try it with made-up data
that stays in that browser.
