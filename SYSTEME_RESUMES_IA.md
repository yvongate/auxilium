# Système de Résumés IA Post-Intervention

## 📋 Vue d'ensemble

Le système de résumés IA permet de **protéger les données utilisateurs** en remplaçant les médias lourds (photos, audio, vidéos) par des résumés texte générés par l'intelligence artificielle.

### Objectifs

1. **Protection de la vie privée** : Supprimer les médias sensibles après l'intervention
2. **Optimisation du stockage** : Économiser ~3 MB par urgence (résumé = 2-5 KB vs médias = 2-5 MB)
3. **Conservation de l'information** : Garder TOUTE l'information essentielle dans le résumé
4. **Conformité RGPD** : Rétention limitée (12 mois) et suppression automatique

---

## 🔄 Workflow Complet

```
┌─────────────────────────────────────────────────────────┐
│ 1. URGENCE CLÔTURÉE                                     │
│    Status: "cloture"                                    │
│    Médias: photo_url, audio_url                         │
│    Données: transcript, chat_messages, ia_result        │
└────────────────┬────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────┐
│ 2. GÉNÉRATION DU RÉSUMÉ IA                              │
│    POST /emergency-sessions/{id}/generate-summary       │
│                                                          │
│    • Récupération des données complètes                 │
│    • Génération résumé avec DeepInfra (Qwen3-VL)        │
│    • Sauvegarde en EmergencySessionSummary              │
└────────────────┬────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────┐
│ 3. SUPPRESSION DES MÉDIAS                               │
│                                                          │
│    • Suppression photo_url de Supabase Storage          │
│    • Suppression audio_url de Supabase Storage          │
│    • Mise à jour EmergencySession (URLs → NULL)         │
│    • Stockage économisé: ~3 MB                          │
└────────────────┬────────────────────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────────────────────┐
│ 4. RÉSUMÉ DISPONIBLE                                    │
│    Dashboard → Résumés                                  │
│    Rétention: 12 mois                                   │
└────────────────┬────────────────────────────────────────┘
                 │
                 ▼ (après 12 mois)
┌─────────────────────────────────────────────────────────┐
│ 5. SUPPRESSION AUTOMATIQUE                              │
│    POST /cron/cleanup-old-summaries                     │
│    (cron quotidien à 3h du matin)                       │
└─────────────────────────────────────────────────────────┘
```

---

## 🚀 Utilisation

### 1. Générer un résumé (Pompier)

Après avoir clôturé une urgence, générer le résumé :

```bash
POST https://auxilium-backend.onrender.com/emergency-sessions/{session_id}/generate-summary
```

**Réponse:**
```json
{
  "success": true,
  "summary_id": 123,
  "summary": "# Résumé d'Intervention...",
  "media_deleted": true,
  "storage_saved_mb": 3.2,
  "chat_messages_count": 15,
  "emergency_type": "Incendie",
  "severity_level": "Élevée",
  "total_duration_seconds": 1800
}
```

### 2. Lister les résumés (Dashboard)

```bash
GET https://auxilium-backend.onrender.com/emergency-summaries?limit=20&offset=0
```

**Filtres disponibles:**
- `emergency_type` : Incendie, Accident, Malaise, Agression, Autre
- `severity_level` : Critique, Élevée, Moyenne, Faible

### 3. Voir un résumé détaillé

```bash
GET https://auxilium-backend.onrender.com/emergency-summaries/{summary_id}
```

**Données retournées:**
- ✅ Résumé IA complet (Markdown)
- ✅ Transcription audio originale
- ✅ Messages chat (victime ↔ pompier)
- ✅ Analyse IA (JSON)
- ✅ Métadonnées (durée, localisation, etc.)
- ❌ Médias (photo/audio) → **SUPPRIMÉS**

### 4. Nettoyage automatique (Cron)

À configurer pour s'exécuter quotidiennement :

```bash
POST https://auxilium-backend.onrender.com/cron/cleanup-old-summaries
```

**Supprime tous les résumés > 12 mois**

---

## 📊 Structure du Résumé IA

Le résumé IA généré par DeepInfra (Qwen3-VL-8B-Thinking) contient :

```markdown
# Résumé d'Intervention d'Urgence #123

## 📋 Informations Générales

- **Date/Heure**: 15/01/2025 à 14:30
- **Type d'urgence**: Incendie
- **Gravité**: Élevée
- **Localisation**: 123 Rue de la Paix, 75001 Paris
- **Statut final**: Clôturé

## 🚨 Contexte de l'Urgence

[Paragraphe narratif décrivant la situation...]

## 🤖 Analyse IA

- **Décision**: Urgence validée
- **Type détecté**: Incendie domestique
- **Niveau de gravité**: Élevée
- **Confiance**: 95%
- **Justification**: Présence de flammes visibles et fumée dense...

## ⏱️ Timeline de l'Intervention

1. **14:30** - Création de l'urgence par la victime
2. **14:31** - Analyse IA complétée (urgence validée)
3. **14:32** - Pompier connecté à l'appel vidéo
4. **14:45** - Intervention terminée avec succès
5. **15:00** - Clôture de l'intervention

## 💬 Échanges Clés

[Résumé des messages chat importants...]

## ✅ Résultat de l'Intervention

[Description de la résolution...]

## 📊 Métriques

- **Temps de réponse**: 2 minutes
- **Durée totale**: 30 minutes
- **Nombre de messages échangés**: 15 messages

## 📝 Notes Additionnelles

[Informations complémentaires...]
```

---

## 🗄️ Modèle de Données

### EmergencySessionSummary

```python
class EmergencySessionSummary(Base):
    id                      INTEGER PRIMARY KEY
    session_id              INTEGER UNIQUE (FK → emergency_sessions.id)

    # Résumé IA
    ai_summary              TEXT (Markdown complet)

    # Données préservées
    transcript              TEXT (transcription audio)
    chat_messages           TEXT (JSON des messages)
    ia_analysis             TEXT (JSON de l'analyse IA)

    # Métadonnées
    emergency_type          TEXT
    severity_level          TEXT
    response_time_seconds   INTEGER
    total_duration_seconds  INTEGER

    # Localisation (anonymisée)
    address                 TEXT
    location_lat            FLOAT
    location_lng            FLOAT

    # IDs (pseudonymisés)
    user_id                 INTEGER
    firefighter_id          INTEGER

    # Timestamps
    emergency_started_at    TIMESTAMP
    emergency_closed_at     TIMESTAMP
    summary_generated_at    TIMESTAMP (default: now())
    media_deleted_at        TIMESTAMP
```

---

## 🔒 Politique de Rétention

### Médias (photo/audio/vidéo)

**Rétention : 0 mois**

- ❌ Supprimés **immédiatement** après génération du résumé
- ✅ Protection maximale de la vie privée
- ✅ Optimisation du stockage

### Résumés IA

**Rétention : 12 mois (1 an)**

- ✅ Suffisant pour analytics annuels et tendances saisonnières
- ✅ Permet la formation continue des pompiers
- ✅ Dataset pour amélioration des modèles ML/IA
- ✅ Conformité RGPD (rétention limitée)

**Pourquoi 12 mois ?**

1. **Légal** : Période minimale pour audit et conformité
2. **Analytics** : Identifier les tendances annuelles et saisonnières
3. **ML/IA** : Dataset suffisant pour fine-tuning
4. **Formation** : Cas d'étude récents pour former nouveaux pompiers
5. **Stockage** : Résumé texte = 2-5 KB (vs 2-5 MB pour médias)

---

## 💰 Économies de Stockage

### Calcul par urgence

| Type de donnée | Taille moyenne | Rétention | Total |
|----------------|----------------|-----------|-------|
| Photo          | 1-2 MB         | 0 mois    | 0 MB  |
| Audio          | 1-2 MB         | 0 mois    | 0 MB  |
| **Résumé IA**  | **2-5 KB**     | **12 mois** | **~5 KB** |

**Économie par urgence : ~3 MB (99.8% de réduction !)**

### Projection annuelle (1000 urgences/an)

| Scénario | Sans résumés | Avec résumés | Économie |
|----------|--------------|--------------|----------|
| Stockage total | ~3 GB | ~5 MB | **~3 GB (99.8%)** |
| Coût Supabase (Storage) | $75/an | $0.25/an | **$74.75/an** |

---

## 🛠️ Configuration Technique

### 1. Variables d'environnement

La clé API DeepInfra est **déjà configurée** dans `backend/config.env` :

```env
DEEPINFRA_API_KEY=votre-cle-deepinfra
```

✅ Aucune configuration supplémentaire nécessaire ! Nous utilisons la même IA que pour l'analyse d'urgence.

### 2. Installation des dépendances

```bash
cd backend
pip install requests  # Déjà installé
```

✅ Aucune dépendance supplémentaire nécessaire ! Nous utilisons `requests` qui est déjà installé.

### 3. Créer les tables

Les tables sont créées automatiquement au démarrage du backend grâce à SQLAlchemy :

```python
# backend/models.py
Base.metadata.create_all(bind=engine)
```

### 4. Configurer le cron job

**Option A : Cron système (Linux/macOS)**

```bash
# Ouvrir le crontab
crontab -e

# Ajouter cette ligne (exécution quotidienne à 3h du matin)
0 3 * * * curl -X POST https://auxilium-backend.onrender.com/cron/cleanup-old-summaries
```

**Option B : Service tiers (Render, Heroku, etc.)**

Configurer un "Scheduled Job" :
- URL : `https://auxilium-backend.onrender.com/cron/cleanup-old-summaries`
- Méthode : POST
- Fréquence : Quotidien à 3h00

---

## 📱 Interface Dashboard

### Page Liste des Résumés

**URL :** `https://auxilium.app/dashboard/summaries`

**Fonctionnalités :**
- ✅ Liste paginée (20 résumés par page)
- ✅ Filtres par type d'urgence et gravité
- ✅ Statistiques (total interventions, stockage économisé)
- ✅ Navigation fluide vers détails

### Page Détail d'un Résumé

**URL :** `https://auxilium.app/dashboard/summaries/{id}`

**Fonctionnalités :**
- ✅ Résumé IA complet (Markdown formaté)
- ✅ Onglets : Résumé / Transcription / Chat / Analyse IA
- ✅ Métadonnées complètes
- ✅ Localisation sur carte

---

## 🧪 Tests

### Test manuel du workflow complet

1. **Créer une urgence test** (via mobile app)
2. **Clôturer l'urgence** (dashboard pompier)
3. **Générer le résumé** :
   ```bash
   curl -X POST https://auxilium-backend.onrender.com/emergency-sessions/123/generate-summary
   ```
4. **Vérifier la suppression des médias** :
   - ✅ `photo_url` et `audio_url` = NULL dans la DB
   - ✅ Fichiers supprimés de Supabase Storage
5. **Consulter le résumé** :
   - Dashboard → Résumés → Cliquer sur le résumé
   - Vérifier que le Markdown est bien rendu

### Test du cron de nettoyage

```bash
# Simulation : Créer un résumé avec date ancienne
# Modifier manuellement summary_generated_at dans la DB pour être > 12 mois

# Exécuter le cron
curl -X POST https://auxilium-backend.onrender.com/cron/cleanup-old-summaries

# Vérifier que le résumé a été supprimé
```

---

## 📈 Utilisation des Résumés

Les résumés IA peuvent être utilisés pour :

### 1. Formation des Pompiers
- Cas d'étude réels et récents
- Analyse des interventions réussies et difficiles
- Identification des bonnes pratiques

### 2. Analytics & KPIs
- Temps de réponse moyen par type d'urgence
- Taux de validation IA par gravité
- Tendances géographiques (heatmaps)
- Saisonnalité des urgences

### 3. Amélioration IA
- Fine-tuning des modèles de triage
- Validation de la précision de l'IA
- Ajustement des seuils de confiance

### 4. Audit & Conformité
- Preuves d'intervention
- Respect des SLA (temps de réponse)
- Conformité RGPD

### 5. Recherche & Santé Publique
- Données anonymisées pour études académiques
- Identification des zones à risque
- Optimisation des ressources

---

## ⚠️ Limitations & Considérations

### Limites

1. **Coût IA** : ~$0.0002 par résumé (DeepInfra - Qwen3-VL)
   - Projection : 1000 urgences/an = **$0.20/an** (ultra économique !)

2. **Temps de génération** : 2-5 secondes par résumé
   - ULTRA RAPIDE, PAS DE COLD START
   - Non bloquant (peut être fait en arrière-plan)

3. **Qualité du résumé** : Dépend de la qualité des données d'entrée
   - Transcription claire → Résumé détaillé
   - Transcription bruitée → Résumé approximatif

### Considérations RGPD

1. **Droit à l'oubli** : Possibilité de supprimer un résumé sur demande
   ```bash
   DELETE /emergency-summaries/{id}
   ```

2. **Pseudonymisation** : Les résumés utilisent des IDs, pas de noms
   - User ID au lieu de nom complet
   - Firefighter ID au lieu de nom de pompier

3. **Consentement** : Informer les utilisateurs à l'inscription
   - "Vos médias seront supprimés après l'intervention"
   - "Un résumé anonymisé sera conservé 12 mois"

4. **Sécurité** : Accès aux résumés réservé aux pompiers authentifiés
   - Authentification JWT obligatoire
   - Row-Level Security sur Supabase

---

## 🎯 Roadmap

### Phase 1 : MVP (Actuel)
- ✅ Génération manuelle du résumé par endpoint
- ✅ Dashboard de visualisation
- ✅ Suppression médias après génération
- ✅ Cron de nettoyage 12 mois

### Phase 2 : Automatisation (3 mois)
- 🔲 Génération automatique à la clôture de l'urgence
- 🔲 Notification pompier quand résumé généré
- 🔲 Export PDF des résumés pour archivage

### Phase 3 : Analytics (6 mois)
- 🔲 Dashboard analytics avec graphiques
- 🔲 Heatmap géographique des urgences
- 🔲 Rapports mensuels automatiques

### Phase 4 : ML/IA (12 mois)
- 🔲 Fine-tuning du modèle de triage avec résumés
- 🔲 Prédiction de la gravité basée sur historique
- 🔲 Recommandations automatiques pour optimisation

---

## 📞 Support

Pour toute question ou problème :

1. **Documentation** : Ce fichier
2. **Code** :
   - Backend : `backend/summary_service.py` + `backend/main.py`
   - Frontend : `frontend_web/auxilium_web/app/dashboard/summaries/`
3. **Logs** : Consulter les logs du backend pour erreurs de génération

---

## 📝 Changelog

### Version 1.0.0 (2025-01-15)

**Ajouts :**
- ✅ Modèle `EmergencySessionSummary`
- ✅ Service `summary_service.py` (génération avec DeepInfra - Qwen3-VL)
- ✅ Endpoints API :
  - `POST /emergency-sessions/{id}/generate-summary`
  - `GET /emergency-summaries`
  - `GET /emergency-summaries/{id}`
  - `POST /cron/cleanup-old-summaries`
- ✅ Pages dashboard :
  - `/dashboard/summaries` (liste)
  - `/dashboard/summaries/{id}` (détail)
- ✅ Suppression automatique médias Supabase
- ✅ Documentation complète

**Améliorations futures :**
- Automatisation complète du workflow
- Export PDF
- Analytics avancées
- ML/IA avec fine-tuning

---

**Dernière mise à jour** : 15 janvier 2025
**Version** : 1.0.0
**IA utilisée** : DeepInfra (Qwen3-VL-8B-Thinking) - ULTRA RAPIDE, PAS DE COLD START, $0.0002/résumé
