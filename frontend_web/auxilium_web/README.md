# Dashboard Pompiers - Auxilium

## 🎯 Fonctionnalités

### Carte interactive de la Côte d'Ivoire
- **Mapbox** : Carte haute qualité avec votre token personnalisé
- **Centrage** : Automatiquement centré sur la Côte d'Ivoire
- **Zoom** : Niveau 7 pour voir tout le pays
- **Marqueurs** : Signalements d'urgence avec couleurs et icônes

### Types de signalements
- 🔥 **Incendie** (rouge) - Feux, explosions
- 🏥 **Médical** (vert) - Accidents, urgences médicales
- 🚑 **Secours** (bleu) - Sauvetage, personnes coincées
- 🚗 **Accident** (orange) - Accidents de la route

### Niveaux de gravité
- 🔴 **Élevé** - Intervention immédiate requise
- 🟡 **Moyen** - Intervention dans l'heure
- 🟢 **Faible** - Intervention non urgente

### Statuts des signalements
- **En attente** - Nouveau signalement
- **À affecter** - En attente d'assignation
- **En cours** - Intervention en cours
- **Clôturé** - Intervention terminée

## 🚀 Utilisation

### Connexion
1. Accédez à `http://localhost:3000/login`
2. Connectez-vous avec :
   - Email : `pompier@casern.fr`
   - Mot de passe : `password123`

### Navigation
- **Carte** : Cliquez et glissez pour naviguer
- **Zoom** : Molette de la souris ou boutons +/-
- **Marqueurs** : Cliquez pour voir les détails
- **Sidebar** : Liste des signalements avec filtres

### Actions sur les signalements
- **Prendre en charge** : Assigner le signalement
- **Détails** : Voir plus d'informations
- **Itinéraire** : Obtenir la route (à implémenter)

## 🛠️ Configuration

### Token Mapbox
Le token est configuré dans `lib/mapbox.ts` :
```typescript
export const MAPBOX_CONFIG = {
  accessToken: "sk.eyJ1IjoieXZvbmxlYmciLCJhIjoiY21oODdoOXhnMHczbjJsczU5dm5uZ2c2eSJ9.wnZIg7PDt6UK7mBpukPknQ",
  // ...
}
```

### Coordonnées de la Côte d'Ivoire
- **Centre** : Longitude: -5.5471, Latitude: 7.5400
- **Zoom** : 7 (vue d'ensemble du pays)

### Signalements d'exemple
Les signalements sont définis dans `app/dashboard/page.tsx` :
- Abidjan (Cocody, Plateau, Yopougon)
- Coordonnées réalistes de la Côte d'Ivoire
- Données complètes (adresse, victimes, assignation)

## 📱 Responsive Design

### Desktop
- Sidebar fixe à gauche (320px)
- Carte pleine largeur à droite
- Header avec informations du pompier

### Mobile (à implémenter)
- Sidebar en overlay
- Carte pleine écran
- Navigation par onglets

## 🔧 Développement

### Structure des fichiers
```
app/
├── dashboard/
│   └── page.tsx          # Page principale du dashboard
├── login/
│   └── page.tsx          # Page de connexion
components/
├── EmergencyMap.tsx      # Composant carte Mapbox
└── login-form.tsx        # Formulaire de connexion
lib/
├── mapbox.ts             # Configuration Mapbox
└── utils.ts              # Utilitaires
types/
└── emergency.ts          # Types TypeScript
```

### Ajout de nouveaux signalements
```typescript
const newReport: EmergencyReport = {
  id: 5,
  longitude: -4.0,
  latitude: 5.3,
  type: 'fire',
  severity: 'high',
  description: 'Nouveau signalement',
  timestamp: new Date().toISOString(),
  status: 'en_attente',
  address: 'Abidjan, Cocody'
}
```

### Personnalisation des couleurs
Modifiez `lib/mapbox.ts` :
```typescript
export const EMERGENCY_TYPES = {
  fire: {
    color: '#FF4444',  // Rouge pour incendie
    icon: '🔥',
    label: 'Incendie'
  },
  // ...
}
```

## 🚨 Prochaines étapes

1. **Intégration backend** : Récupérer les vrais signalements
2. **Géolocalisation** : Position des pompiers en temps réel
3. **Notifications** : Alertes pour nouveaux signalements
4. **Chat** : Communication entre pompiers
5. **Historique** : Archives des interventions
6. **Rapports** : Statistiques et analyses

## 📞 Support

Pour toute question ou problème :
- Vérifiez la console du navigateur
- Assurez-vous que le backend est démarré
- Vérifiez la connexion à Mapbox

