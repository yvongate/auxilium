# Guide de deploiement sur Render

## Prerequis

1. Un compte GitHub
2. Un compte Render (gratuit) : https://render.com
3. Un compte Supabase (gratuit) : https://supabase.com

## Etape 1 : Preparer le code

### 1.1 Pusher le code sur GitHub

```bash
# Ajouter tous les fichiers
git add .

# Creer un commit
git commit -m "Preparation pour deploiement Render"

# Pousser vers GitHub
git push origin main
```

Si vous n'avez pas encore de repository GitHub :

```bash
# Creer un nouveau repository sur GitHub, puis :
git remote add origin https://github.com/votre-username/auxilium.git
git branch -M main
git push -u origin main
```

## Etape 2 : Deployer sur Render

### 2.1 Creer un nouveau Web Service

1. Allez sur https://dashboard.render.com
2. Cliquez sur "New +" puis "Web Service"
3. Connectez votre repository GitHub "auxilium"
4. Configuration :
   - **Name** : `auxilium-backend`
   - **Region** : Frankfurt (ou la plus proche)
   - **Branch** : `main`
   - **Root Directory** : Laissez vide
   - **Runtime** : `Python 3`
   - **Build Command** : `cd backend && pip install -r requirements.txt`
   - **Start Command** : `cd backend && uvicorn main:app --host 0.0.0.0 --port $PORT`

### 2.2 Configurer les variables d'environnement

Dans l'onglet "Environment", ajoutez ces variables :

| Variable | Valeur |
|----------|--------|
| `PYTHON_VERSION` | `3.9.0` |
| `DATABASE_URL` | (sera fourni automatiquement par Render) |
| `SECRET_KEY` | (generer une cle aleatoire forte) |
| `SUPABASE_URL` | `https://votre-projet.supabase.co` |
| `SUPABASE_SERVICE_KEY` | (votre service key Supabase) |
| `COLAB_AI_URL` | (URL ngrok de votre Colab) |
| `API_HOST` | `0.0.0.0` |
| `DEBUG` | `False` |

### 2.3 Creer une base de donnees PostgreSQL

1. Dans le dashboard Render, cliquez sur "New +" puis "PostgreSQL"
2. Configuration :
   - **Name** : `auxilium-db`
   - **Database** : `auxilium`
   - **User** : `auxilium_user`
   - **Region** : Meme region que votre Web Service
   - **Plan** : Free

3. Une fois creee, copiez l'**Internal Database URL**
4. Collez-la dans la variable `DATABASE_URL` de votre Web Service

### 2.4 Deployer

1. Cliquez sur "Create Web Service"
2. Render va automatiquement deployer votre backend
3. Attendez que le deploiement se termine (5-10 minutes)
4. Vous obtiendrez une URL comme : `https://auxilium-backend.onrender.com`

## Etape 3 : Configurer votre application mobile

Dans votre application mobile, remplacez l'URL du backend par celle de Render :

```typescript
// Avant
const API_URL = "http://192.168.1.5:8002";

// Apres
const API_URL = "https://auxilium-backend.onrender.com";
```

## Etape 4 : Tester le deploiement

### 4.1 Verifier la sante du serveur

```bash
curl https://auxilium-backend.onrender.com/health
```

Reponse attendue :
```json
{
  "status": "healthy",
  "database": "connected"
}
```

### 4.2 Verifier la connexion IA

```bash
curl https://auxilium-backend.onrender.com/ai/status
```

## Problemes courants

### Le service ne demarre pas

- Verifiez les logs dans le dashboard Render
- Assurez-vous que toutes les variables d'environnement sont configurees
- Verifiez que `requirements.txt` contient toutes les dependances

### Erreur de connexion a la base de donnees

- Verifiez que `DATABASE_URL` est correctement configuree
- Assurez-vous que la base de donnees PostgreSQL est dans la meme region

### Erreur CORS

Ajoutez l'URL de votre application mobile dans `main.py` :

```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://votre-app.com",
        "https://auxilium-backend.onrender.com",
        # ... autres origines
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

## Plan gratuit Render - Limitations

- Le service s'endort apres 15 minutes d'inactivite
- Premiere requete peut prendre 30-60 secondes
- 750 heures gratuites par mois
- Base de donnees limitee a 1 Go

## Upgrade vers un plan payant (optionnel)

Pour eviter que le service s'endorme :
- Plan Starter : 7$/mois
- Service toujours actif
- Plus de ressources

## Support

En cas de probleme :
- Logs Render : https://dashboard.render.com
- Documentation Render : https://render.com/docs
- Support Render : support@render.com
