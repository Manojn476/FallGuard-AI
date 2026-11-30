# FallGuard AI — Personalized Fall Detection Using Adaptive Machine Learning

A mobile app (React Native / Expo) that watches the phone's **accelerometer and gyroscope live**, detects possible falls with a **Random Forest trained on SisFall**, adapts its decision threshold to **each user's own movement**, and, if the person doesn't respond, **emails and texts their emergency contacts a Google Maps link** to where they are.

```
darshan/
├── fallguard/        Shared Python core: SisFall loader, 120-feature extractor, adaptive threshold
├── ml/               Training pipeline (train.py), synthetic-data generator, parity vectors
├── backend/          FastAPI + SQLite + SHAP (optional server)
├── models/           Trained model (rf_model.joblib) + metrics.json
├── firebase/         Firestore security rules
└── mobile/           Expo app (Android / iOS)
    ├── src/ml/       On-device features + Random Forest + threshold (TypeScript mirror of fallguard/)
    ├── src/state/    Auth + live monitoring engine
    ├── src/services/ Firebase, alerts (email/SMS/location), backend client
    └── src/app/      Screens (expo-router)
```

## How it works

| Step | Where | What happens |
|---|---|---|
| 1. Sensing | phone | Accelerometer (g) + gyroscope (°/s) at 50 Hz |
| 2. Windowing | phone | Every 0.5 s, the last 3 s are resampled onto exactly 150 points |
| 3. Features | phone | 8 channels (ax, ay, az, \|a\|, gx, gy, gz, \|ω\|) × 15 statistics = **120 features** |
| 4. Model | phone | Random Forest (exported from scikit-learn to JSON) → P(fall) |
| 5. Personal decision | phone | Alarm if `P(fall) ≥ personal threshold` **and** `peak |a| ≥ personal impact gate` |
| 6. Safety check | phone | Full-screen "Are you OK?" with a 15–60 s countdown, vibration and haptics |
| 7. Dispatch | phone + Firebase | GPS → email via Firebase → SMS (Twilio via backend, or the phone's SMS app) → history |
| 8. Explanation | phone / server | Tree-path attribution on the phone; true **SHAP** from the backend when it can be reached |

Detection runs **entirely on the phone**, so it still works with no network. The backend is optional.

### The personalized adaptive threshold
* **Calibration (90 s of normal movement):** every window is scored. The threshold is set to `99th percentile of your normal scores + 0.15` (clamped to 0.35–0.90), and the impact gate to `95th percentile of your normal peaks + 0.15 g` (clamped to 1.3–2.0 g, so it can never hide a real fall).
* **Online learning:** each "I'm OK" moves the threshold halfway toward that false alarm's score, plus 0.02 (capped at 0.92).
* `ml/train.py` reports how the global 0.5 threshold compares with the personalized one on **held-out subjects**. These scores appear on the Insights screen.

## 1. Train the model on SisFall

> ⚠️ **The repository currently ships a DEMO model trained on synthetic data** (`ml/make_synthetic_sisfall.py`), only so the whole pipeline could be run end to end. Its scores mean nothing. The app shows a "Demo model" warning until you retrain.

1. Download the SisFall dataset (published by Sucerquia et al. 2017) and unzip it so you have `SisFall_dataset/SA01/D01_SA01_R01.txt` and so on.
2. Run:
```powershell
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
.\.venv\Scripts\python ml\train.py --data C:\path\to\SisFall_dataset
.\.venv\Scripts\python ml\make_parity_vectors.py --data C:\path\to\SisFall_dataset
cd mobile; node scripts/parity-test.ts
```
`train.py` writes `models/` (for the backend) and `mobile/assets/model/` (for the app). The parity test confirms that the TypeScript features and forest match Python/scikit-learn. Options: `--trees 60 --max-depth 12 --min-leaf 4` (more trees means a larger app bundle).

## 2. Firebase (accounts + email alerts)

1. Create a Firebase project and add a **Web app**. Copy its config into `mobile/.env` (start from `mobile/.env.example`).
2. **Authentication → Sign-in method →** enable **Email/Password**.
3. **Firestore Database →** create the database, then deploy the rules:
   ```powershell
   cd firebase; npx firebase-tools deploy --only firestore:rules --project <your-project-id>
   ```
4. **Email:** install the **"Trigger Email from Firestore"** extension (`firebase/firestore-send-email`):
   * Collection: `mail`
   * SMTP URI: for example `smtps://youraddress@gmail.com@smtp.gmail.com:465` with a Gmail **App Password**, or SendGrid/Mailgun SMTP
   * The app writes `{ to: [...], message: { subject, text, html }, uid }` to `mail/`, and the extension sends it.

   The extension requires the Blaze (pay-as-you-go) plan. Without Firebase keys the app runs in **offline demo** mode: data stays on the device and email is skipped.

## 3. Backend (optional: SHAP, uploads, server SMS, history)

```powershell
.\.venv\Scripts\python -m uvicorn backend.main:app --host 0.0.0.0 --port 8000
```
Set `EXPO_PUBLIC_API_URL=http://<your-PC-LAN-IP>:8000` in `mobile/.env`. Optional environment variables on the server:

| Variable | Purpose |
|---|---|
| `FALLGUARD_API_KEY` | Requires an `X-API-Key` header (set the same value in `EXPO_PUBLIC_API_KEY`) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Sends SMS automatically, without anyone pressing "Send" |

Endpoints: `GET /health`, `GET /model/metrics`, `POST /predict`, `POST /explain` (SHAP), `POST /upload` (SisFall .txt or CSV), `POST /calibrate`, `POST /feedback`, `POST /events`, `GET /users/{id}/events`, `POST /alert/sms`. Interactive docs are at `http://localhost:8000/docs`.

## 4. Run the mobile app

```powershell
cd mobile; npm install; npx expo start
```
Scan the QR code with **Expo Go** on a physical phone. Simulators and browsers have no real motion sensors. Every native module the app uses is included in Expo Go. For a standalone APK: `npx eas-cli@latest build -p android --profile preview`.

Optional: set `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (Places API "New") to list nearby hospitals inside the app. Without it, the app opens a Google Maps hospital search.

## Screens
* **Sign in / Sign up / Offline demo**: Firebase email-and-password authentication
* **Onboarding**: personal details → up to 3 emergency contacts (email + phone) → permissions
* **Monitor**: animated shield, live |a| and |ω| waveforms, a risk gauge with the personal limit, sensor rate, and quick actions
* **Calibrate**: 1–2 minute personalization with a progress ring, then a before/after comparison
* **Alert**: pulsing countdown with "I'm OK" / "Send help now", live dispatch checklist, call contact, hospitals, and the factors behind the alert
* **History**: every alert with its outcome, location, delivery status and explanation
* **Insights**: accuracy, precision, recall, F1, AUC, confusion matrix, threshold trade-off curve with your own threshold marked, global vs personalized comparison, top features
* **Profile**: details, contacts, calibration, countdown length, auto-SMS, connection status
* **Hospitals / Analyze file**: nearby care; upload a recording for server-side analysis with SHAP

## Known limitations
* **The app must stay open.** Monitoring runs while the app is in the foreground (the screen is kept awake). Background monitoring with the screen off needs a development build with an Android foreground service or iOS background modes. This is the next step.
* **Sensor placement differs from SisFall.** SisFall was recorded with a waist-worn device. A phone in a pocket has a different orientation, which affects the per-axis features (the magnitude features are not affected). Calibration offsets part of this. Collecting some phone-recorded data and fine-tuning will help most.
* **SMS without Twilio** opens the phone's SMS app with the message filled in, and the user must press Send. Only the Twilio path sends unattended. Email through Firebase is always unattended.
* **Unsigned backend requests.** The backend trusts the `user_id` it receives. Before production, verify Firebase ID tokens on the server (firebase-admin).
* This is a research prototype, **not a certified medical device**.
