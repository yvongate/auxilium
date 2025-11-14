"""
Script pour créer toutes les tables dans Supabase à partir des modèles SQLAlchemy
Exécuter ce script pour synchroniser la base de données avec models.py
"""

from database import engine, Base
from models import (
    User, Operator, Firefighter, BannedDevice,
    EmergencySession, SessionUpdate, Location, AILog, Call,
    FirefighterAlert  # Nouvelle table pour les alertes pompier
)

def create_all_tables():
    """
    Crée toutes les tables définies dans models.py dans la base Supabase
    """
    print("=" * 80)
    print("CREATION DES TABLES DANS SUPABASE")
    print("=" * 80)
    print("\nTables à créer:")
    print("  1. users")
    print("  2. operators")
    print("  3. firefighters")
    print("  4. banned_devices")
    print("  5. emergency_sessions")
    print("  6. session_updates")
    print("  7. locations")
    print("  8. ai_logs")
    print("  9. calls")
    print("  10. firefighter_alerts  [NOUVELLE TABLE]")
    print("\n" + "=" * 80)

    try:
        # Créer toutes les tables
        Base.metadata.create_all(bind=engine)

        print("\n[SUCCES]")
        print("\nToutes les tables ont ete creees dans Supabase.")
        print("Vous pouvez maintenant voir 'firefighter_alerts' dans votre dashboard Supabase.")
        print("\n" + "=" * 80)

    except Exception as e:
        print(f"\n[ERREUR] lors de la creation des tables:")
        print(f"   {str(e)}")
        print("\nVérifiez:")
        print("  1. DATABASE_URL dans config.env est correct")
        print("  2. Vous avez les permissions sur Supabase")
        print("  3. La connexion réseau fonctionne")
        print("\n" + "=" * 80)
        raise

if __name__ == "__main__":
    create_all_tables()
