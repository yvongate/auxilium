"""
Script pour garder Modal chaud (eviter cold starts)
A executer toutes les 4 minutes via un cron job
"""
import requests
import time

MODAL_URL = "https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run"

def ping_modal():
    """Ping Modal pour garder le GPU chaud"""
    try:
        print(f"[{time.strftime('%H:%M:%S')}] Ping Modal...")
        response = requests.get(MODAL_URL + "/", timeout=10)

        if response.status_code == 200:
            print(f"[{time.strftime('%H:%M:%S')}] OK - Modal est chaud")
            return True
        else:
            print(f"[{time.strftime('%H:%M:%S')}] Erreur {response.status_code}")
            return False
    except Exception as e:
        print(f"[{time.strftime('%H:%M:%S')}] Erreur: {e}")
        return False

if __name__ == "__main__":
    ping_modal()
