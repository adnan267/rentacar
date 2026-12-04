# Rent A Car Manager — developed by Xeon Net (xeonnet.site)

Android app for rent-a-car businesses. Xeon Net gives the app to many companies; each company has its own logins and its own data.

## How it works
- **Logins:** users log in with their mobile number and password (email is optional; the Xeon Net admin can still use email). The first login on a phone needs the internet. Then the user sets a 4–6 digit PIN and the app opens offline with the PIN. The login is checked online at least every 7 days. A blocked user, a blocked company or an expired subscription locks the app at the next online check. The app locks again after 5 minutes in the background. After 5 wrong PINs the full login is needed again.
- **Roles:**
  - *Xeon Net admin* creates companies with their owner login, blocks or unblocks companies, and sets the subscription end date.
  - *Owner* uses the app and creates, blocks or resets the passwords of staff logins.
  - *Staff* use the app (bookings, customers, cars, payments, handover, return, invoices, reports).
- **Data:** everything is saved on the phone first, so the app works without internet. Only logins and the text records (bookings, payments, customers, cars) go online. When there is internet they are copied to the online backup and to the other phones of the same company. If a phone is reset, install the app and log in to get them back. If two phones change the same record, the newest change is kept.
- **Pictures stay on the phone:** CNIC and customer photos are never uploaded, so they use no online space. They are lost if the phone is reset.
- **Car videos:** record (or choose) a video of the car at handover, at return, or any time from the vehicle page. Videos are saved only on the phone, never uploaded. Each video has a "Save in gallery" button to keep a copy in the phone gallery.
- **Branding:** each company has its own name and logo (set by Xeon Net admin). They show in the app, on invoices and in the PDF. The app itself is branded Xeon Net: start screen, footer on every screen, "About app", the PDF footer and WhatsApp messages.
- **Invoice:** one A4 page (left: customer, rent, documents, terms, signatures; right: big car photos at handover and return). Save to a phone folder, print, or send as PDF; or send the details as a WhatsApp message to the customer.
- **Payments:** receive any amount at any time (advance, balance, extra after return). Bookings can be cancelled before handover (advance kept or given back). Cars and customers can be edited.
- **Speed:** data is kept in memory after the first read, photos are saved at most 1600 px, lists show the newest 30-50 first.

- **Bookings in one go:** the customer (CNIC, name, mobile, photos) and the car (number, name, model, rent) are typed in the booking. A known CNIC or car number fills the details; new ones are saved automatically.
- **Look:** light red-and-white theme, home screen tiles, bank-style PIN pad, car app icon.
- **Xeon Net admin dashboard:** monthly income from subscriptions, payments received (last 6 months), companies to collect from, online data use per company, and recording subscription payments (which extend the end date).

## Files
- `App.js`: main screens. `src/Login.js`: login and PIN. `src/Admin.js`: Xeon Net admin panel and owner staff screen.
- `src/api.js`: phone storage and cloud sync. `src/auth.js`: logins, PIN, offline rules. `src/config.js`: app name, server keys, limits.
- `supabase/migrations/001_init.sql`: database tables and security rules. `supabase/functions/admin`: server function that creates companies and users.

## Server setup (once)
1. Create a Supabase project and run `supabase/migrations/001_init.sql`.
2. Deploy `supabase/functions/admin`.
3. Create the first Xeon Net admin (works only once):
   `curl -X POST https://<project>.supabase.co/functions/v1/admin -H "apikey: <anon key>" -H "Content-Type: application/json" -d '{"action":"setup","name":"Xeon Net Admin","email":"...","password":"..."}'`
4. Put the project URL and anon key in `src/config.js`.

## Get the APK
GitHub → **Actions** → **Build APK** → **Run workflow** (it also runs on every push to `main`). After about 10 minutes the newest APK is at https://github.com/adnan267/rentacar/releases/download/apk-latest/RentACarManager.apk — open that link on the phone and install it (allow "install unknown apps"). It is also under Artifacts on the run page.

For the Play Store (signing key, AAB file, privacy policy, store listing) see `docs/PLAY_STORE.md`.

## Run on a computer
`npm install`, then `npx expo start`. Expo Go cannot run all features. Use a development build or the APK.
