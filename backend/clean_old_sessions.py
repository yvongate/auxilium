#!/usr/bin/env python3
"""
Script pour nettoyer les anciennes sessions d'urgence
"""

from database import SessionLocal
from models import EmergencySession
from datetime import datetime, timedelta

def clean_old_sessions(days_old: int = 0, status_filter: list = None):
    """
    Supprimer les anciennes sessions

    Args:
        days_old: Supprimer les sessions de plus de X jours (0 = toutes)
        status_filter: Liste des statuts à supprimer (None = tous)
    """
    db = SessionLocal()

    try:
        query = db.query(EmergencySession)

        # Filtrer par statut si spécifié
        if status_filter:
            query = query.filter(EmergencySession.status.in_(status_filter))

        # Filtrer par date si spécifié
        if days_old > 0:
            cutoff_date = datetime.now() - timedelta(days=days_old)
            query = query.filter(EmergencySession.created_at < cutoff_date)

        sessions = query.all()
        count = len(sessions)

        if count == 0:
            print("✅ Aucune session à supprimer")
            return

        print(f"📊 Sessions trouvées: {count}")
        for session in sessions:
            print(f"  - Session #{session.id} - {session.status} - {session.created_at}")

        # Demander confirmation
        confirm = input(f"\n⚠️  Voulez-vous vraiment supprimer ces {count} session(s) ? (oui/non): ")

        if confirm.lower() in ['oui', 'o', 'yes', 'y']:
            for session in sessions:
                db.delete(session)
            db.commit()
            print(f"✅ {count} session(s) supprimée(s) avec succès !")
        else:
            print("❌ Annulé")

    except Exception as e:
        print(f"❌ Erreur: {e}")
        db.rollback()
    finally:
        db.close()


def show_menu():
    """Afficher le menu interactif"""
    print("\n" + "="*50)
    print("🧹 NETTOYAGE DES SESSIONS D'URGENCE")
    print("="*50)
    print("\nQue voulez-vous supprimer ?")
    print("1. Toutes les sessions")
    print("2. Sessions en cours d'appel (en_cours_appel)")
    print("3. Sessions à affecter (a_affecter)")
    print("4. Sessions de plus de 7 jours")
    print("5. Annuler")
    print()

    choice = input("Votre choix (1-5): ")

    if choice == "1":
        clean_old_sessions(days_old=0, status_filter=None)
    elif choice == "2":
        clean_old_sessions(days_old=0, status_filter=['en_cours_appel'])
    elif choice == "3":
        clean_old_sessions(days_old=0, status_filter=['a_affecter'])
    elif choice == "4":
        clean_old_sessions(days_old=7, status_filter=None)
    elif choice == "5":
        print("❌ Annulé")
    else:
        print("❌ Choix invalide")


if __name__ == "__main__":
    show_menu()
