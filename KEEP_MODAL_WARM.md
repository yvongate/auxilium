# Garder Modal Chaud - Éviter les Cold Starts

## Problème

Modal endort le GPU après **5 minutes** d'inactivité:
- **Cold start**: 60 secondes (première urgence après pause)
- **Warm**: 8 secondes (urgences suivantes)

## Solution: Cron Job Gratuit

Appelez automatiquement votre backend toutes les 4 minutes pour garder Modal chaud.

---

## Configuration - cron-job.org (Gratuit) ⭐ RECOMMANDÉ

### Étape 1: Créer un compte

1. Allez sur: https://cron-job.org
2. Cliquez sur **"Sign Up"**
3. Créez votre compte (email + mot de passe)
4. Confirmez votre email

### Étape 2: Créer le Cron Job

1. Connectez-vous sur https://cron-job.org
2. Cliquez sur **"Create Cron Job"**

3. **Configuration**:
   ```
   Title: Keep Modal Warm - Auxilium
   URL: https://auxilium-backend.onrender.com/keep-warm
   Schedule: */4 * * * * (Every 4 minutes)
   ```

4. **Paramètres avancés**:
   - Enable: ✅ ON
   - Request timeout: 30 seconds
   - HTTP method: GET
   - Save responses: ❌ OFF (pour économiser de l'espace)

5. Cliquez sur **"Create"**

### Étape 3: Vérifier

Attendez 4 minutes, puis vérifiez:

1. **Logs cron-job.org**:
   - Status: 200 OK
   - Response: `{"status":"success","modal":"warm"}`

2. **Test manuel**:
   ```bash
   curl https://auxilium-backend.onrender.com/keep-warm
   ```

   Résultat attendu:
   ```json
   {
     "status": "success",
     "modal": "warm",
     "message": "Modal GPU est chaud - pas de cold start"
   }
   ```

---

## Alternatives

### Option 2: UptimeRobot (Gratuit)

1. Allez sur: https://uptimerobot.com
2. Créez un compte
3. Créez un monitor:
   - Type: HTTP(s)
   - URL: `https://auxilium-backend.onrender.com/keep-warm`
   - Interval: 5 minutes (gratuit)
4. Activez le monitor

**Limitation**: Intervalle minimum = 5 minutes (vs 4 minutes idéal)

### Option 3: EasyCron (Gratuit)

1. Allez sur: https://www.easycron.com
2. Créez un compte
3. Créez un cron job:
   - URL: `https://auxilium-backend.onrender.com/keep-warm`
   - Expression: `*/4 * * * *`

**Limitation**: 100 exécutions/mois gratuit seulement

---

## Résultats Attendus

### Sans Keep-Warm ❌

```
09:00 - Urgence 1: 60s (cold start)
09:02 - Urgence 2: 8s
09:05 - Urgence 3: 8s
[10 minutes sans urgence]
09:15 - Urgence 4: 60s (cold start à nouveau)
```

### Avec Keep-Warm ✅

```
09:00 - Urgence 1: 8s (Modal déjà chaud!)
09:02 - Urgence 2: 8s
09:05 - Urgence 3: 8s
09:15 - Urgence 4: 8s (toujours chaud)
09:30 - Urgence 5: 8s
```

**Gain**: 52 secondes économisées par urgence (après 5min d'inactivité)

---

## Coûts

### cron-job.org (Recommandé)
- **Plan gratuit**: ✅
- **Exécutions**: Illimitées
- **Intervalle minimum**: 1 minute
- **Idéal pour Auxilium**

### UptimeRobot
- **Plan gratuit**: ✅
- **Monitors**: 50
- **Intervalle minimum**: 5 minutes
- **Fonctionne mais moins optimal**

### Coût Modal
Le keep-warm ping ne coûte **rien** sur Modal car:
- C'est juste un health check (endpoint `/`)
- Pas de transcription
- Pas d'analyse IA
- Juste garder le GPU réveillé

---

## FAQ

### Q: Ça va augmenter mes coûts Modal?
**R:** Non! Le ping `/keep-warm` ne fait que vérifier que Modal est en ligne. Aucune transcription, aucune IA. C'est gratuit.

### Q: Pourquoi 4 minutes et pas 5?
**R:** Modal s'endort après 5 minutes. En appelant toutes les 4 minutes, on a une marge de sécurité.

### Q: Que se passe-t-il si le cron job échoue?
**R:** Modal s'endormira et la prochaine urgence aura un cold start (60s). Ce n'est pas grave, juste plus lent.

### Q: Combien d'urgences par jour pour éviter le cold start naturellement?
**R:** Si vous avez au moins 1 urgence toutes les 5 minutes (288/jour), Modal reste chaud naturellement. Sinon, utilisez le keep-warm.

---

## Monitoring

### Vérifier que ça fonctionne

1. **Dashboard cron-job.org**:
   - Allez dans "Executions"
   - Vérifiez que les appels réussissent (200 OK)

2. **Logs Render**:
   ```
   INFO: GET /keep-warm HTTP/1.1" 200 OK
   ```

3. **Test d'urgence**:
   - Envoyez une urgence après 10 minutes d'inactivité
   - Devrait prendre ~8s au lieu de ~60s

---

## Résumé

✅ **Configurer cron-job.org** (5 minutes)
✅ **Intervalle: 4 minutes**
✅ **URL: https://auxilium-backend.onrender.com/keep-warm**
✅ **Résultat: Transcriptions 7x plus rapides** (8s vs 60s)

**Date**: 2025-11-10
**Version**: 1.0
