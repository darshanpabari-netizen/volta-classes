# Volta Classes: setup checklist (evening session)

About 45 minutes on your personal laptop, in Chrome, signed in to your tutor Google account.
Claude does the clicking where it can. You do every sign-in, and you handle the two secrets yourself.

## A. Firebase (the database and sign-in)
1. Go to console.firebase.google.com and click **Create a project**. Name: `volta-classes`
   (Firebase adds a suffix if the name is taken). Turn Google Analytics **off**.
2. **Build > Authentication > Get started > Google**: enable it, choose your email as the support email.
3. **Build > Firestore Database > Create database**: location **asia-south1 (Mumbai)**, start in
   **production mode**. Nothing can be read until our security rules are deployed.
4. **Project settings > General > Your apps > Web (</>)**: nickname `Volta`, tick **Firebase Hosting**.
   Copy the `firebaseConfig` values into `app/config.js`. These are public by design.
5. **Project settings > Cloud Messaging > Web Push certificates > Generate key pair**.
   Copy the key into `vapidKey` in `app/config.js`.
6. **Project settings > Service accounts > Generate new private key**. A JSON file downloads.
   **This is secret.** You keep it. Claude never sees it.
7. Google Cloud console > **IAM**: give the `firebase-adminsdk-...` account these extra roles so
   GitHub can publish the app: **Firebase Hosting Admin**, **Firebase Rules Admin**, **Service Usage Consumer**.

## B. GitHub (code, reminders and backups)
8. Claude creates the public repo **volta-classes** and uploads this folder.
   It holds only code and the public Firebase settings, never data or keys.
9. In that repo: **Settings > Secrets and variables > Actions**
   - Secret `FIREBASE_SA`: **you** paste the whole JSON file from step 6.
   - Variables: `FIREBASE_PROJECT_ID` (e.g. volta-classes-1a2b3), `APP_URL` (e.g. https://volta-classes-1a2b3.web.app),
     secret `TUTOR_EMAIL` = your tutor Google email (kept secret, never in the code)
10. Claude creates the **private** repo **volta-backups** and uploads the backup folder.
    Add secrets there too: `FIREBASE_SA` (same JSON) and `BACKUP_PASSPHRASE`
    (a long phrase you choose; save it in your password manager, since backups can't be opened without it).
11. Run **Actions > Deploy app**. The app goes live at your `APP_URL`, and the security rules go live with it.
12. Run **Actions > Reminders** and **Actions > Nightly backup** once by hand to check they work.

## C. First test
13. Open the app on your phone, sign in, and open settings: check the receipt name and the "track fees from" date.
14. Create one batch. Add a test student with a **second Gmail of yours** as the parent email.
15. Sign in as that test parent on another phone or browser: consent, then create a join code.
16. Turn on notifications on both, then cancel or move a class and check the push arrives within about 5 to 10 minutes.

When that works, invite one friendly parent for a week, then everyone.
