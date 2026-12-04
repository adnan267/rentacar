# Play Store par app — Xeon Net ka hisaab (Rent A Car Manager)

App Play Store ke liye tayyar kar di gayi hai. Yeh kaam abhi ho chuke hain:
- Package name: `com.xeonnet.rentacar`. Yeh ek dafa Play Store par chala gaya to kabhi badal nahi sakta.
- Har GitHub build ka apna build number (versionCode) hota hai, jo Play Store har upload par maangta hai.
- Xeon Net ki apni signing key (upload key) ban chuki hai. GitHub mein 4 secrets lagne ke baad har build mein yeh do files banti hain:
  - `RentACarManager.apk`: direct install ke liye, jaise abhi.
  - `rentacar-playstore-aab`: Play Store par upload karne ki file (Actions → run → Artifacts).
- Privacy policy: `docs/privacy-policy.html` (link neeche hai).
- App mein "About app" screen hai. Is mein Xeon Net, version, privacy policy aur "Request account deletion" hai, jo Play Store ki policy ke liye zaroori hai.

## 1. Signing key ke secrets lagana (ek dafa)
`Play signing key - KEEP SAFE.txt` file mein likha hai. GitHub → adnan267/rentacar → **Settings → Secrets and variables → Actions → New repository secret** mein yeh 4 secrets daalein:
`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.

**Zaroori:**
- Key file (`rentacar-upload-key.jks`) aur password wali file Google Drive aur USB dono par sambhaal kar rakhein. Yeh ghum ho jaye to nayi updates sign nahi hongi, jab tak Google key reset na kare (is mein kuch din lagte hain).
- Secrets lagne ke baad nayi APK ka signature badal jata hai. Purani test APK ek dafa **uninstall** kar ke nayi install karein, warna "App not installed" aayega. Uninstall se phone ki photos aur videos mit jati hain. Online data (bookings, customers) login se wapis aa jata hai. Is liye yeh kaam clients ko app dene se **pehle** kar lein.

## 2. Privacy policy ka link on karna (ek click)
GitHub → adnan267/rentacar → **Settings → Pages**. Source mein "Deploy from a branch" chunein, branch `multi-company-login` (main mein merge karne ke baad `main`), folder `/docs`, phir **Save**.
Link yeh banega: https://adnan267.github.io/rentacar/privacy-policy.html
Chahein to yahi page xeonnet.site par bhi laga sakte hain. Phir `src/config.js` mein `PRIVACY_URL` badal dein.

## 3. Google Play Console account
- Fee: 25 dollar, sirf ek dafa.
- **Organization account (Xeon Net ke naam se)** behtar hai. Store par developer ka naam "Xeon Net" aata hai, aur 12 testers / 14 din wali shart nahi lagti. Iske liye Xeon Net ka **D-U-N-S number** chahiye (free hai, lekin milne mein 30 din tak lag sakte hain).
- **Personal account** mein naye account par production se pehle 12 testers ke saath 14 din closed testing lazmi hai.

## 4. Play Console mein app banana
1. Create app → App name: **Rent A Car Manager**, default language English, App, Free.
2. **App signing:** "Let Google manage" (recommended). Pehli AAB upload karte hi Google upload key ko pehchan leta hai.
3. **App access:** reviewers ke liye ek demo company aur login dein (mobile number + password), aur likhein: "Log in with the mobile number and password, then create a 4-digit PIN". Admin panel se "Play Review Demo" naam ki company bana dein.
4. **Ads:** No ads.
5. **Content rating:** Questionnaire → category "Utility / Productivity". Violence, adult content wagaira sab "No".
6. **Target audience:** 18+.
7. **Data safety** (yeh jawab dein):
   - Data collect hota hai: **Yes**. Encrypted in transit: **Yes**. Users deletion request kar sakte hain: **Yes** (app mein "Request account deletion").
   - Personal info: Name, Phone number, Email (optional), Other info (CNIC number, address). Maqsad: App functionality, Account management. Share: No.
   - Financial info: Purchase/payment history (rent payments ka record). Maqsad: App functionality.
   - Photos and videos: phone se bahar nahi jaate, is liye "collected" mein nahi aate.
   - Data third parties ko nahi bechte, ads ya analytics nahi.
8. **Privacy policy URL:** upar wala link.
9. **Permissions declaration:** Camera / Microphone: "Car condition videos and customer document photos". Agar Play photos/videos permission ke baare mein pooche to batayein: sirf user ke kehne par car video gallery mein save hoti hai.

## 5. Store listing (copy-paste)
**Short description (80 chars):**
Rent-a-car bookings, customers, cars, payments and A4 invoices — by Xeon Net.

**Full description:**
Rent A Car Manager is the complete app for rent-a-car businesses, designed and developed by Xeon Net.

• Bookings in one step: customer, CNIC, car and dates
• Open bookings: rent is worked out automatically at return
• Hand over and return with odometer, fuel, 4 car photos and a live car video
• Customer photo, CNIC and driving licence photos (kept only on your phone)
• Payments any time: advance, balance and extra charges, with deposit settlement
• One-page A4 PDF invoice with car photos — save, print or send on WhatsApp
• WhatsApp messages to customers in one tap
• Reports: monthly income, outstanding, income by car, CSV export
• Works offline; data is backed up online for your company and shared between your phones
• Owner and staff logins, PIN lock, Urdu and English

Rent A Car Manager is for registered businesses. Ask Xeon Net (xeonnet.site) for your company account.

**Graphics needed:** app icon 512×512 (assets/icon.png se bana sakte hain), feature graphic 1024×500, at least 2 phone screenshots (Home, Booking, Invoice, Reports).

## 6. Har nayi update
1. `app.json` mein `version` barha dein (jaise 1.1.0 → 1.2.0). Build number GitHub khud barhata hai.
2. GitHub → Actions → Build APK → Run workflow.
3. Run khatam hone par Artifacts se `rentacar-playstore-aab` download karein → Play Console → Production (ya Testing) → Create release → upload.
