# Migration Base de Données - Production (Render)

## 🎯 Objectif
Ajouter les colonnes `full_name`, `age`, `phone_number` à la table `users` en production.

## ⚠️ IMPORTANT
Cette migration doit être exécutée APRÈS le redéploiement du code sur Render.

---

## 📋 Méthode 1 : Via le Shell Render (RECOMMANDÉ)

### Étape 1 : Accéder au Shell Render
1. Allez sur https://dashboard.render.com
2. Cliquez sur votre service **auxilium-backend**
3. Cliquez sur l'onglet **"Shell"** en haut
4. Un terminal s'ouvre dans votre serveur

### Étape 2 : Exécuter la migration
Dans le terminal Render, tapez :

```bash
# Aller dans le dossier backend
cd /opt/render/project/src/backend

# Exécuter le script de migration
python migration_add_personal_info.py
```

### Résultat attendu :
```
Debut de la migration...
Ajout de la colonne 'full_name'...
Colonne 'full_name' ajoutee
Ajout de la colonne 'age'...
Colonne 'age' ajoutee
Ajout de la colonne 'phone_number'...
Colonne 'phone_number' ajoutee
Migration terminee avec succes!
```

✅ **Si vous voyez ce message : Migration réussie !**

---

## 📋 Méthode 2 : Via SQL direct (Alternative)

Si le Shell Render ne fonctionne pas, vous pouvez exécuter le SQL directement sur Supabase.

### Étape 1 : Accéder à Supabase
1. Allez sur https://supabase.com/dashboard
2. Sélectionnez votre projet **Auxilium**
3. Cliquez sur **"SQL Editor"** dans le menu de gauche

### Étape 2 : Exécuter le SQL
Copiez-collez ce SQL et cliquez sur "Run" :

```sql
-- Ajouter la colonne full_name
ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name TEXT;

-- Ajouter la colonne age
ALTER TABLE users ADD COLUMN IF NOT EXISTS age INTEGER;

-- Ajouter la colonne phone_number
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number TEXT;

-- Vérifier que les colonnes ont été ajoutées
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'users'
AND column_name IN ('full_name', 'age', 'phone_number');
```

### Résultat attendu :
```
column_name    | data_type
---------------|----------
full_name      | text
age            | integer
phone_number   | text
```

✅ **Si vous voyez ces 3 lignes : Migration réussie !**

---

## 🧪 Vérification

### Test 1 : Vérifier que les colonnes existent
Sur Supabase SQL Editor :

```sql
SELECT * FROM users LIMIT 1;
```

Vous devriez voir les colonnes `full_name`, `age`, `phone_number` (même si elles sont NULL pour les anciens utilisateurs).

### Test 2 : Tester la création d'un utilisateur
Avec Postman ou curl :

```bash
curl -X POST https://auxilium-backend.onrender.com/users \
  -H "Content-Type: application/json" \
  -d '{
    "device_id": "test_migration_12345",
    "full_name": "Test Migration",
    "age": 30,
    "phone_number": "+33 6 12 34 56 78",
    "verified": true
  }'
```

Réponse attendue :
```json
{
  "id": 123,
  "device_id": "test_migration_12345",
  "full_name": "Test Migration",
  "age": 30,
  "phone_number": "+33 6 12 34 56 78",
  "verified": true,
  "created_at": "2025-11-09T..."
}
```

✅ **Si vous recevez cette réponse : Migration fonctionnelle !**

---

## ❌ Dépannage

### Erreur : "column already exists"
**Cause :** La colonne existe déjà (migration déjà exécutée)
**Solution :** Aucune action nécessaire, c'est normal ! ✅

### Erreur : "permission denied"
**Cause :** Problème de permissions sur Render
**Solution :** Utilisez la Méthode 2 (SQL direct sur Supabase)

### Erreur : "DATABASE_URL non définie"
**Cause :** Variable d'environnement manquante sur Render
**Solution :**
1. Allez dans Render > Service > Environment
2. Vérifiez que `DATABASE_URL` est définie
3. Si non, ajoutez-la avec la valeur de Supabase

---

## 📊 Récapitulatif des changements

### Anciennes colonnes (avant migration)
- id
- device_id
- apple_user_id
- card_recto_url
- card_verso_url
- verified
- created_at

### Nouvelles colonnes (après migration)
- id
- device_id
- apple_user_id
- card_recto_url
- card_verso_url
- verified
- created_at
- **full_name** ✨ NOUVEAU
- **age** ✨ NOUVEAU
- **phone_number** ✨ NOUVEAU

---

## 🎯 Impact

Une fois la migration effectuée :
- ✅ Les nouveaux utilisateurs pourront s'inscrire avec nom/âge/téléphone
- ✅ Les pompiers verront ces infos lors des appels vidéo
- ✅ Les anciens utilisateurs auront ces champs à NULL (pas de problème)
- ✅ L'app mobile fonctionnera correctement

---

## ⏱️ Ordre des opérations

```
1. ✅ Code pushé sur GitHub
2. ✅ Render détecte et redéploie automatiquement (en cours...)
3. ⏳ VOUS ÊTES ICI : Exécuter la migration
4. ⏳ Tester l'inscription d'un nouvel utilisateur
5. ✅ Tout fonctionne !
```

---

## 📞 Support

Si vous rencontrez un problème :
1. Vérifiez les logs Render : Dashboard > Logs
2. Vérifiez Supabase : Database > Tables > users
3. Contactez le support si nécessaire

Date de création : 2025-11-09
Auteur : Claude Code
