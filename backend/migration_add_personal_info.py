"""
Migration pour ajouter les informations personnelles à la table users
Date: 2025-11-09
"""

from sqlalchemy import create_engine, text
import os
from dotenv import load_dotenv

# Charger les variables d'environnement
load_dotenv()

# Utiliser la même URL que database.py
SUPABASE_DB_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:auxiliumseralechangement1%40@db.vuknogfptlcilsthhdgj.supabase.co:5432/postgres"
)

# Créer la connexion à la base de données
engine = create_engine(SUPABASE_DB_URL)

def run_migration():
    """
    Ajouter les colonnes full_name, age, et phone_number à la table users
    """
    print("Debut de la migration...")

    with engine.connect() as conn:
        try:
            # Ajouter la colonne full_name si elle n'existe pas
            print("Ajout de la colonne 'full_name'...")
            conn.execute(text("""
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS full_name TEXT;
            """))
            conn.commit()
            print("Colonne 'full_name' ajoutee")

            # Ajouter la colonne age si elle n'existe pas
            print("Ajout de la colonne 'age'...")
            conn.execute(text("""
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS age INTEGER;
            """))
            conn.commit()
            print("Colonne 'age' ajoutee")

            # Ajouter la colonne phone_number si elle n'existe pas
            print("Ajout de la colonne 'phone_number'...")
            conn.execute(text("""
                ALTER TABLE users
                ADD COLUMN IF NOT EXISTS phone_number TEXT;
            """))
            conn.commit()
            print("Colonne 'phone_number' ajoutee")

            print("Migration terminee avec succes!")

        except Exception as e:
            print(f"Erreur lors de la migration: {e}")
            conn.rollback()
            raise

if __name__ == "__main__":
    run_migration()
