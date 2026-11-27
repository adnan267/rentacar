# Allah Hu Rent a Car - mobile app (test version)

Data is saved on the phone only (no internet or server needed). Uninstalling the app deletes the data.

## Get the APK without installing anything on your computer
1. Make a free account on github.com and create a new **private** repository.
2. Upload ALL files of this folder to it (including the hidden `.github` folder). If `.github` does not upload, click Add file > Create new file, type `.github/workflows/build-apk.yml` as the name and paste the content of that file from this folder.
3. Open the **Actions** tab. If asked, click the green button to enable workflows. Choose **Build APK** and press **Run workflow**.
4. Wait about 15 to 30 minutes. Open the finished run, scroll to **Artifacts** and download **allah-hu-apk** (a zip). Unzip it to get the `.apk`.
5. Send the APK to your phone (WhatsApp, cable or Google Drive), tap it, allow "install unknown apps" for that app, and install.

This APK is for testing. It is not for the Play Store.

## Run on a computer instead
`npm install`, then `npx expo start` and scan the QR code with Expo Go.
