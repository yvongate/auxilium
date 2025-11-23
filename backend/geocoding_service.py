"""
Service de géocodage inversé avec recherche de Points d'Intérêt (POI)

Système HYBRIDE OPTIMISÉ (Quota-Aware) :
1. Essaie d'abord Google Places (utiliser quota gratuit 200 req/mois)
2. Si quota Google épuisé → Bascule sur OpenStreetMap (gratuit illimité)

Stratégie intelligente :
- Google Places = 200 premiers appels/mois GRATUITS + POI excellents
- OSM = Gratuit illimité pour le reste du mois
- Reset automatique chaque 1er du mois

Exemple de sortie :
"Abidjan, Koumassi, Sopim près de l'église Vase d'Honneur (47m)"
"""

import requests
import time
import os
import json
from datetime import datetime
from pathlib import Path
from typing import Optional, Dict, List, Tuple
from dotenv import load_dotenv
import logging

# Charger variables d'environnement
load_dotenv()

logger = logging.getLogger(__name__)

# Configuration Nominatim (OpenStreetMap)
NOMINATIM_BASE_URL = "https://nominatim.openstreetmap.org"
USER_AGENT = "Auxilium/1.0 (Emergency Services App)"  # Requis par Nominatim

# Configuration Google Places API
GOOGLE_PLACES_API_KEY = os.getenv("GOOGLE_PLACES_API_KEY", "")
GOOGLE_PLACES_BASE_URL = "https://maps.googleapis.com/maps/api/place"
GOOGLE_MONTHLY_FREE_QUOTA = 200  # Quota gratuit Google Places

# Fichier de suivi du quota Google
QUOTA_FILE = Path(__file__).parent / ".google_places_quota.json"

# Catégories de POI à rechercher (par priorité)
POI_CATEGORIES = [
    "amenity=place_of_worship",  # Églises, mosquées, temples
    "amenity=hospital",           # Hôpitaux
    "amenity=school",             # Écoles
    "amenity=university",         # Universités
    "shop=supermarket",           # Supermarchés
    "shop=mall",                  # Centres commerciaux
    "amenity=police",             # Commissariats
    "amenity=fire_station",       # Casernes de pompiers
    "amenity=townhall",           # Mairies
    "tourism=monument",           # Monuments
    "amenity=fuel",               # Stations essence
    "amenity=bank",               # Banques
    "amenity=restaurant",         # Restaurants connus
    "building=commercial",        # Bâtiments commerciaux
]


# === GESTION DU QUOTA GOOGLE PLACES ===

def _load_quota_data() -> Dict:
    """Charge les données de quota Google Places depuis le fichier."""
    try:
        if QUOTA_FILE.exists():
            with open(QUOTA_FILE, 'r') as f:
                return json.load(f)
    except Exception as e:
        logger.warning(f"⚠️ Erreur lecture quota file: {e}")

    # Données par défaut
    return {
        "month": datetime.now().strftime("%Y-%m"),
        "count": 0,
        "last_reset": datetime.now().isoformat()
    }


def _save_quota_data(data: Dict):
    """Sauvegarde les données de quota dans le fichier."""
    try:
        with open(QUOTA_FILE, 'w') as f:
            json.dump(data, f, indent=2)
    except Exception as e:
        logger.error(f"❌ Erreur sauvegarde quota: {e}")


def _check_and_reset_quota() -> Dict:
    """
    Vérifie si on est dans un nouveau mois et réinitialise le quota si nécessaire.
    Returns: Données de quota actualisées
    """
    data = _load_quota_data()
    current_month = datetime.now().strftime("%Y-%m")

    # Reset si nouveau mois
    if data.get("month") != current_month:
        logger.info(f"🔄 Nouveau mois détecté: {current_month}. Reset du quota Google Places.")
        data = {
            "month": current_month,
            "count": 0,
            "last_reset": datetime.now().isoformat()
        }
        _save_quota_data(data)

    return data


def _has_google_quota_available() -> bool:
    """
    Vérifie si le quota gratuit Google Places est encore disponible ce mois-ci.
    """
    if not GOOGLE_PLACES_API_KEY:
        return False

    data = _check_and_reset_quota()
    available = data.get("count", 0) < GOOGLE_MONTHLY_FREE_QUOTA

    if available:
        logger.debug(f"✅ Quota Google disponible: {data['count']}/{GOOGLE_MONTHLY_FREE_QUOTA}")
    else:
        logger.info(f"⚠️ Quota Google épuisé: {data['count']}/{GOOGLE_MONTHLY_FREE_QUOTA} → Bascule sur OSM")

    return available


def _increment_google_quota():
    """Incrémente le compteur d'utilisation du quota Google Places."""
    data = _check_and_reset_quota()
    data["count"] = data.get("count", 0) + 1
    _save_quota_data(data)
    logger.debug(f"📊 Quota Google utilisé: {data['count']}/{GOOGLE_MONTHLY_FREE_QUOTA}")


# === FIN GESTION QUOTA ===


def get_address_with_poi(latitude: float, longitude: float) -> Dict[str, any]:
    """
    Récupère l'adresse complète avec POI proches pour des coordonnées GPS.

    Args:
        latitude: Latitude GPS
        longitude: Longitude GPS

    Returns:
        Dict contenant:
        - full_address: Adresse complète formatée avec POI
        - base_address: Adresse de base (ville, quartier, rue)
        - nearest_poi: POI le plus proche (nom + distance)
        - all_pois: Liste de tous les POI trouvés
        - raw_data: Données brutes de Nominatim
    """
    try:
        logger.info(f"🗺️ Géocodage inversé pour: {latitude}, {longitude}")

        # Étape 1: Reverse geocoding (coordonnées → adresse de base)
        base_address_data = _reverse_geocode(latitude, longitude)

        if not base_address_data:
            logger.warning("⚠️ Impossible d'obtenir l'adresse de base")
            return {
                "full_address": f"Coordonnées: {latitude:.6f}, {longitude:.6f}",
                "base_address": None,
                "nearest_poi": None,
                "all_pois": [],
                "raw_data": None
            }

        # Formater l'adresse de base
        base_address = _format_base_address(base_address_data)
        logger.info(f"📍 Adresse de base: {base_address}")

        # Étape 2: Rechercher les POI avec système HYBRIDE OPTIMISÉ
        # STRATÉGIE: Google d'abord (quota gratuit), puis OSM

        pois = []

        # 2.1. Essayer Google Places si quota disponible
        if _has_google_quota_available():
            logger.info("🔄 Quota Google disponible → Utilisation de Google Places API...")
            pois = _search_google_places(latitude, longitude, radius_meters=500)

            if len(pois) > 0:
                _increment_google_quota()  # Incrémenter seulement si résultats trouvés
                logger.info(f"✅ Google Places: {len(pois)} POI trouvés")
            else:
                logger.info("⚠️ Google Places: 0 POI → Essai OSM...")
                pois = _search_nearby_pois(latitude, longitude, radius_meters=500)
                logger.info(f"🏛️ OSM: {len(pois)} POI trouvés")

        # 2.2. Sinon utiliser OSM (quota Google épuisé ou pas de clé API)
        else:
            logger.info("🗺️ Quota Google épuisé ou indisponible → Utilisation d'OSM...")
            pois = _search_nearby_pois(latitude, longitude, radius_meters=500)
            logger.info(f"🏛️ OSM: {len(pois)} POI trouvés")

        # Étape 3: Sélectionner le POI le plus proche
        nearest_poi = pois[0] if pois else None

        # Étape 4: Formater l'adresse complète
        full_address = _format_full_address(base_address, nearest_poi, pois)

        logger.info(f"✅ Adresse finale: {full_address}")

        return {
            "full_address": full_address,
            "base_address": base_address,
            "nearest_poi": nearest_poi,
            "all_pois": pois[:3],  # Garder les 3 plus proches
            "raw_data": base_address_data
        }

    except Exception as e:
        logger.error(f"❌ Erreur géocodage: {e}", exc_info=True)
        return {
            "full_address": f"Coordonnées: {latitude:.6f}, {longitude:.6f}",
            "base_address": None,
            "nearest_poi": None,
            "all_pois": [],
            "raw_data": None
        }


def _reverse_geocode(latitude: float, longitude: float) -> Optional[Dict]:
    """
    Reverse geocoding : coordonnées GPS → adresse
    """
    try:
        url = f"{NOMINATIM_BASE_URL}/reverse"
        params = {
            "lat": latitude,
            "lon": longitude,
            "format": "json",
            "addressdetails": 1,
            "zoom": 18,  # Niveau de détail maximum
        }
        headers = {
            "User-Agent": USER_AGENT
        }

        response = requests.get(url, params=params, headers=headers, timeout=10)
        response.raise_for_status()

        # Respect de la limite Nominatim (1 req/sec)
        time.sleep(1)

        return response.json()

    except Exception as e:
        logger.error(f"Erreur reverse geocoding: {e}")
        return None


def _search_nearby_pois(latitude: float, longitude: float, radius_meters: int = 200) -> List[Dict]:
    """
    Recherche les POI (Points d'Intérêt) dans un rayon donné.

    Returns:
        Liste de POI triés par distance (le plus proche en premier)
        Chaque POI contient: {name, category, distance_meters, lat, lon}
    """
    all_pois = []

    try:
        # Convertir rayon mètres → degrés (approximation: 1 degré ≈ 111km)
        radius_deg = radius_meters / 111000

        # Construire la bounding box autour du point
        bbox = f"{longitude - radius_deg},{latitude - radius_deg},{longitude + radius_deg},{latitude + radius_deg}"

        # Rechercher pour chaque catégorie de POI
        for category in POI_CATEGORIES:
            url = f"{NOMINATIM_BASE_URL}/search"
            params = {
                "format": "json",
                "viewbox": bbox,
                "bounded": 1,
                "limit": 5,
                "amenity": category.split("=")[1] if "amenity" in category else None,
                "shop": category.split("=")[1] if "shop" in category else None,
                "tourism": category.split("=")[1] if "tourism" in category else None,
                "building": category.split("=")[1] if "building" in category else None,
            }
            # Nettoyer les paramètres None
            params = {k: v for k, v in params.items() if v is not None}

            headers = {"User-Agent": USER_AGENT}

            try:
                response = requests.get(url, params=params, headers=headers, timeout=10)
                response.raise_for_status()
                results = response.json()

                # Calculer la distance pour chaque POI
                for result in results:
                    poi_lat = float(result.get("lat", 0))
                    poi_lon = float(result.get("lon", 0))

                    # Calcul de distance (formule haversine simplifiée)
                    distance = _calculate_distance(latitude, longitude, poi_lat, poi_lon)

                    if distance <= radius_meters:
                        poi_name = result.get("display_name", "").split(",")[0]  # Premier élément

                        all_pois.append({
                            "name": poi_name,
                            "category": _translate_category(category),
                            "distance_meters": int(distance),
                            "lat": poi_lat,
                            "lon": poi_lon,
                            "raw_name": result.get("display_name", "")
                        })

                # Respect limite Nominatim
                time.sleep(1)

            except Exception as e:
                logger.debug(f"Erreur recherche POI {category}: {e}")
                continue

        # Trier par distance (le plus proche en premier)
        all_pois.sort(key=lambda x: x["distance_meters"])

        # Dédupliquer les POI similaires
        unique_pois = []
        seen_names = set()
        for poi in all_pois:
            if poi["name"] not in seen_names:
                unique_pois.append(poi)
                seen_names.add(poi["name"])

        return unique_pois

    except Exception as e:
        logger.error(f"Erreur recherche POI: {e}")
        return []


def _calculate_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calcule la distance en mètres entre deux points GPS (formule de Haversine).
    """
    from math import radians, sin, cos, sqrt, atan2

    R = 6371000  # Rayon de la Terre en mètres

    lat1_rad = radians(lat1)
    lat2_rad = radians(lat2)
    delta_lat = radians(lat2 - lat1)
    delta_lon = radians(lon2 - lon1)

    a = sin(delta_lat / 2) ** 2 + cos(lat1_rad) * cos(lat2_rad) * sin(delta_lon / 2) ** 2
    c = 2 * atan2(sqrt(a), sqrt(1 - a))

    return R * c


def _search_google_places(latitude: float, longitude: float, radius_meters: int = 500) -> List[Dict]:
    """
    Recherche les POI via Google Places API Nearby Search.

    Utilisé en FALLBACK quand OSM ne retourne aucun POI.

    Args:
        latitude: Latitude GPS
        longitude: Longitude GPS
        radius_meters: Rayon de recherche en mètres (max 50000m = 50km)

    Returns:
        Liste de POI triés par distance (le plus proche en premier)
    """
    if not GOOGLE_PLACES_API_KEY:
        logger.warning("⚠️ Clé Google Places API manquante")
        return []

    try:
        # Types de POI prioritaires pour Google Places
        # https://developers.google.com/maps/documentation/places/web-service/supported_types
        place_types = [
            "church",           # Églises
            "mosque",           # Mosquées
            "hospital",         # Hôpitaux
            "school",           # Écoles
            "university",       # Universités
            "supermarket",      # Supermarchés
            "shopping_mall",    # Centres commerciaux
            "police",           # Commissariats
            "fire_station",     # Casernes
            "city_hall",        # Mairies
            "gas_station",      # Stations essence
            "bank",             # Banques
            "restaurant",       # Restaurants
            "pharmacy",         # Pharmacies
            "stadium",          # Stades
        ]

        all_pois = []

        # Appel API Google Places Nearby Search
        url = f"{GOOGLE_PLACES_BASE_URL}/nearbysearch/json"
        params = {
            "location": f"{latitude},{longitude}",
            "radius": radius_meters,
            "key": GOOGLE_PLACES_API_KEY,
            "language": "fr",  # Résultats en français
        }

        try:
            response = requests.get(url, params=params, timeout=10)
            response.raise_for_status()
            data = response.json()

            if data.get("status") == "OK":
                results = data.get("results", [])

                for place in results:
                    # Filtrer uniquement les types de POI pertinents
                    place_types_set = set(place.get("types", []))
                    if not any(t in place_types_set for t in place_types):
                        continue  # Ignorer les POI non pertinents

                    place_name = place.get("name", "")
                    place_lat = place.get("geometry", {}).get("location", {}).get("lat")
                    place_lon = place.get("geometry", {}).get("location", {}).get("lng")

                    if place_name and place_lat and place_lon:
                        # Calculer distance
                        distance = _calculate_distance(latitude, longitude, place_lat, place_lon)

                        # Déterminer catégorie
                        category = _get_google_place_category(place.get("types", []))

                        all_pois.append({
                            "name": place_name,
                            "category": category,
                            "distance_meters": int(distance),
                            "lat": place_lat,
                            "lon": place_lon,
                            "raw_name": place_name,
                            "source": "google"  # Marquer la source
                        })

                logger.info(f"✅ Google Places API retourné {len(all_pois)} POI")

            elif data.get("status") == "ZERO_RESULTS":
                logger.info("ℹ️ Google Places: aucun résultat")

            else:
                logger.warning(f"⚠️ Google Places API status: {data.get('status')}")

        except Exception as e:
            logger.error(f"❌ Erreur Google Places API: {e}")
            return []

        # Trier par distance
        all_pois.sort(key=lambda x: x["distance_meters"])

        return all_pois[:10]  # Limiter à 10 POI max

    except Exception as e:
        logger.error(f"❌ Erreur Google Places: {e}")
        return []


def _get_google_place_category(types: List[str]) -> str:
    """
    Traduit les types Google Places en catégories françaises lisibles.
    """
    type_translations = {
        "church": "Église",
        "mosque": "Mosquée",
        "hospital": "Hôpital",
        "school": "École",
        "university": "Université",
        "supermarket": "Supermarché",
        "shopping_mall": "Centre commercial",
        "police": "Commissariat",
        "fire_station": "Caserne",
        "city_hall": "Mairie",
        "gas_station": "Station essence",
        "bank": "Banque",
        "restaurant": "Restaurant",
        "pharmacy": "Pharmacie",
        "stadium": "Stade",
    }

    for t in types:
        if t in type_translations:
            return type_translations[t]

    return types[0] if types else "Lieu"


def _format_base_address(address_data: Dict) -> str:
    """
    Formate l'adresse de base de manière lisible.

    Priorité: Ville, Quartier/Suburb, Rue
    """
    addr = address_data.get("address", {})

    parts = []

    # Ville
    city = addr.get("city") or addr.get("town") or addr.get("village")
    if city:
        parts.append(city)

    # Quartier / Suburb
    suburb = addr.get("suburb") or addr.get("neighbourhood") or addr.get("hamlet")
    if suburb:
        parts.append(suburb)

    # Rue (optionnel, seulement si pertinent)
    road = addr.get("road")
    if road and len(parts) < 2:  # Ajouter que si pas assez d'infos
        parts.append(road)

    # Pays (en dernier)
    country = addr.get("country")

    if parts:
        base = ", ".join(parts)
        return f"{base}, {country}" if country else base

    # Fallback sur display_name
    return address_data.get("display_name", "Adresse inconnue")


def _format_full_address(base_address: str, nearest_poi: Optional[Dict], all_pois: List[Dict]) -> str:
    """
    Formate l'adresse complète avec le POI le plus proche.

    Format: "Abidjan, Koumassi, Sopim près de l'église Vase d'Honneur (47m)"
    """
    if not nearest_poi:
        return base_address

    # Formater la distance
    distance = nearest_poi["distance_meters"]
    distance_str = f"{distance}m" if distance < 1000 else f"{distance/1000:.1f}km"

    # Construire l'adresse complète
    poi_name = nearest_poi["name"]
    poi_category = nearest_poi["category"]

    # Format: "Ville, Quartier près de [Catégorie] Nom (distance)"
    full = f"{base_address}\nPrès de : {poi_name} ({distance_str})"

    # Ajouter un 2e POI si pertinent et proche
    if len(all_pois) > 1 and all_pois[1]["distance_meters"] < 150:
        poi2 = all_pois[1]
        dist2 = poi2["distance_meters"]
        dist2_str = f"{dist2}m" if dist2 < 1000 else f"{dist2/1000:.1f}km"
        full += f"\nAussi proche : {poi2['name']} ({dist2_str})"

    return full


def _translate_category(category: str) -> str:
    """
    Traduit les catégories OSM en français lisible.
    """
    translations = {
        "amenity=place_of_worship": "Lieu de culte",
        "amenity=hospital": "Hôpital",
        "amenity=school": "École",
        "amenity=university": "Université",
        "shop=supermarket": "Supermarché",
        "shop=mall": "Centre commercial",
        "amenity=police": "Commissariat",
        "amenity=fire_station": "Caserne",
        "amenity=townhall": "Mairie",
        "tourism=monument": "Monument",
        "amenity=fuel": "Station essence",
        "amenity=bank": "Banque",
        "amenity=restaurant": "Restaurant",
        "building=commercial": "Bâtiment commercial",
    }
    return translations.get(category, category)


# Test manuel du service
if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)

    # Test avec des coordonnées d'Abidjan (exemple: Plateau)
    test_lat = 5.3167
    test_lon = -4.0167

    print(f"\n🧪 Test de géocodage pour: {test_lat}, {test_lon}\n")

    result = get_address_with_poi(test_lat, test_lon)

    print("=" * 60)
    print("📍 ADRESSE COMPLÈTE:")
    print(result["full_address"])
    print("=" * 60)
    print(f"\n📌 Adresse de base: {result['base_address']}")

    if result["nearest_poi"]:
        poi = result["nearest_poi"]
        print(f"\n🏛️ POI le plus proche:")
        print(f"   - Nom: {poi['name']}")
        print(f"   - Catégorie: {poi['category']}")
        print(f"   - Distance: {poi['distance_meters']}m")

    if result["all_pois"]:
        print(f"\n📍 Autres POI proches:")
        for poi in result["all_pois"][1:]:
            print(f"   - {poi['name']} ({poi['distance_meters']}m)")
