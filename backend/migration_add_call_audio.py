"""
Migration: Ajouter la colonne call_audio_url à emergency_sessions

Cette colonne stocke l'URL de l'enregistrement audio de l'appel WebRTC
entre la victime et le pompier.

Usage:
    python migration_add_call_audio.py
"""

import os
from sqlalchemy import create_engine, text
from dotenv import load_dotenv
from pathlib import Path

# Charger les variables d'environnement
load_dotenv(Path(__file__).with_name("config.env"))

def run_migration():
    """Ajouter la colonne call_audio_url si elle n'existe pas"""

    # Récupérer l'URL de la base de données
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        print("DATABASE_URL non trouvee dans config.env")
        return False

    print("Connexion a la base de donnees...")
    engine = create_engine(database_url)

    try:
        with engine.connect() as conn:
            # Vérifier si la colonne existe déjà
            result = conn.execute(text("""
                SELECT column_name
                FROM information_schema.columns
                WHERE table_name = 'emergency_sessions'
                AND column_name = 'call_audio_url'
            """))

            if result.fetchone():
                print("La colonne call_audio_url existe deja")
                return True

            # Ajouter la colonne
            print("Ajout de la colonne call_audio_url...")
            conn.execute(text("""
                ALTER TABLE emergency_sessions
                ADD COLUMN call_audio_url TEXT
            """))
            conn.commit()

            print("Migration reussie : colonne call_audio_url ajoutee")
            return True

    except Exception as e:
        print(f"Erreur lors de la migration : {e}")
        return False
    finally:
        engine.dispose()

if __name__ == "__main__":
    print("Demarrage de la migration...")
    success = run_migration()

    if success:
        print("\nMigration terminee avec succes!")
    else:
        print("\nMigration echouee")
        exit(1)
