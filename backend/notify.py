"""Optional server-side SMS via Twilio (so an alert can go out even if the
person cannot press "Send" in the phone's SMS app).

Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER to enable.
Email is sent through Firebase (Firestore `mail` collection + Trigger Email
extension) directly from the app, so it is not handled here.
"""
from __future__ import annotations

import base64
import json
import os
import urllib.error
import urllib.parse
import urllib.request


def sms_configured() -> bool:
    return all(os.environ.get(k) for k in ("TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN", "TWILIO_FROM_NUMBER"))


def send_sms(to_numbers: list[str], body: str) -> dict:
    if not sms_configured():
        return {"sent": 0, "configured": False, "errors": ["Twilio is not configured on the server"]}
    sid = os.environ["TWILIO_ACCOUNT_SID"]
    token = os.environ["TWILIO_AUTH_TOKEN"]
    sender = os.environ["TWILIO_FROM_NUMBER"]
    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
    auth = base64.b64encode(f"{sid}:{token}".encode()).decode()
    sent, errors = 0, []
    for to in to_numbers:
        data = urllib.parse.urlencode({"To": to, "From": sender, "Body": body}).encode()
        req = urllib.request.Request(url, data=data, headers={"Authorization": f"Basic {auth}"})
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                json.load(resp)
                sent += 1
        except urllib.error.HTTPError as e:
            errors.append(f"{to}: HTTP {e.code} {e.read()[:200]!r}")
        except Exception as e:  # network errors
            errors.append(f"{to}: {e}")
    return {"sent": sent, "configured": True, "errors": errors}
