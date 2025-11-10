# Déploiement Whisper sur Modal

## Changements apportés

Le service Modal `auxilium-emergency-ai` a été mis à jour avec :

✅ **Whisper** pour la transcription audio (modèle "small")
✅ **Qwen2-VL** pour l'analyse d'urgence (déjà présent)
✅ **Nouveau endpoint** : `/transcribe`

---

## Architecture mise à jour

```
Modal Service: "auxilium-emergency-ai"
├── GET  /              (health check)
├── POST /transcribe    (Whisper audio → texte)
└── POST /analyze       (Qwen2-VL image+texte → urgence)
```

---

## Étapes de déploiement

### 1. Ouvrir Codespaces

1. Allez sur : https://github.com/yvongate/auxilium
2. Cliquez sur **Code** → **Codespaces** → **Create codespace**
3. Attendez que l'environnement se charge (30 secondes)

### 2. Mettre à jour le fichier sur Codespaces

Dans le terminal Codespaces :

```bash
cd backend

# Pull les derniers changements depuis GitHub
git pull origin main

# Vérifier que modal_emergency_ai.py est à jour
head -5 modal_emergency_ai.py
# Vous devriez voir : "Emergency AI Analysis Server - Deployed on Modal"
# Ligne 4 : "- Audio transcription with Whisper"
```

### 3. Redéployer sur Modal

```bash
# Modal est déjà configuré depuis la dernière fois
modal deploy modal_emergency_ai.py
```

**Temps estimé** : 5-8 minutes (Whisper + Qwen2-VL à télécharger)

### 4. Vérifier le déploiement

Vous devriez voir à la fin :

```
✓ Created classes:
  - WhisperTranscription
  - EmergencyAI
✓ Created web function: fastapi_app
  => https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run
```

**L'URL reste la même !** ✅

### 5. Tester les nouveaux endpoints

#### Test 1 : Health check

```bash
curl https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run/
```

Résultat attendu :
```json
{
  "status": "online",
  "services": {
    "vision_ai": "Qwen2-VL-2B-Instruct",
    "transcription": "Whisper (small)"
  },
  "platform": "Modal",
  "version": "4.0",
  "endpoints": ["/transcribe", "/analyze"]
}
```

#### Test 2 : Transcription (nécessite une vraie URL audio)

```bash
curl -X POST https://yvongate--auxilium-emergency-ai-fastapi-app.modal.run/transcribe \
  -H "Content-Type: application/json" \
  -d '{"audio_url": "https://your-audio-file.m4a"}'
```

---

## Mise à jour du backend Auxilium

Aucun changement nécessaire côté backend pour l'instant !

L'URL Modal reste la même, le backend continue de fonctionner.

---

## Prochaine étape

Une fois Modal redéployé, nous mettrons à jour `audio_transcription.py` dans le backend pour utiliser Modal Whisper au lieu du placeholder.

---

## Coût estimé

**Avec Whisper ajouté :**

| Service | Coût par urgence | Coût mensuel (10/jour) |
|---------|------------------|------------------------|
| Whisper (transcription 5s) | ~$0.01 | ~$3/mois |
| Qwen2-VL (analyse 5s) | ~$0.01 | ~$3/mois |
| **TOTAL** | **~$0.02** | **~$6/mois** |

Pour 30 urgences/jour : ~$18/mois

---

## Support

Si le déploiement échoue :
1. Vérifiez les logs dans le terminal Codespaces
2. L'URL Modal doit rester identique
3. Les deux services (Whisper + Vision) doivent apparaître dans Modal Dashboard

---

Date : 2025-11-10
Version : 4.0
