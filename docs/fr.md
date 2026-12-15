# STRAN Saint-Nazaire

Prochains passages des bus du réseau de Saint-Nazaire (STRAN / Ycéo), sous forme de capteurs, de déclencheurs de scène et d'un widget de tableau de bord.

> **Horaires théoriques.** Le réseau ne publie en open data que ses horaires (GTFS), pas la position des bus en temps réel. Les passages sont ceux de l'horaire : un retard n'est pas signalé.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **STRAN Saint-Nazaire** et cliquez sur **Installer**.
3. Attendez le démarrage du conteneur : l'intégration apparaît dans la liste.

## Configuration

L'intégration utilise le cloud : elle télécharge les horaires une fois par jour (environ 2,5 Mo) et garde une copie pour fonctionner si le serveur est indisponible. Pas de compte, pas de clé d'API.

| Champ                       | Signification                                                                                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Arrêts à suivre             | Noms des arrêts, séparés par des virgules (5 au plus), par ex. `Hôtel de Ville, Gavy`. Accents et casse sans importance. Tous les quais et sens d'un arrêt sont regroupés. |
| Lignes à garder             | Facultatif, par ex. `H1, 4`. Vide = toutes les lignes du réseau urbain.                                                                                                    |
| Alerte avant le passage     | Délai en minutes (1 à 30, 5 par défaut) du déclencheur _Passage imminent_.                                                                                                 |
| Adresse des horaires (GTFS) | Avancé. Par défaut, le flux officiel.                                                                                                                                      |

Le bouton **Vérifier les arrêts et les horaires** télécharge à nouveau les horaires et indique quels arrêts ont été trouvés.

## Appareils

Chaque arrêt suivi est un appareil, avec trois capteurs rafraîchis chaque minute :

- **Prochain passage (minutes)** et **Passage suivant (minutes)** : `1440` signifie aucun passage dans les 24 heures ;
- **Prochain passage** : texte du type `H1 → Montoir l'Ormois, 08:00`.

Ouvrez l'onglet Découverte de l'intégration et ajoutez les arrêts.

## Scènes et tableaux de bord

**Déclencheur**

- _Passage imminent_ : part une fois par bus, quand il passe dans le délai d'alerte. Filtres : arrêt, ligne. Variables : `stop`, `line`, `headsign`, `minutes`, `time`.

**Actions**

- _Obtenir le prochain passage_ : pour un arrêt (et éventuellement une ligne). Sorties : `found`, `minutes`, `line`, `headsign`, `time`. Si rien n'est trouvé, `found` vaut faux (l'action n'échoue pas).
- _Actualiser les horaires_ : télécharge à nouveau les horaires. Sortie : `stops` (nombre d'arrêts suivis).

**Widget**

- _Prochains passages_ : les cinq prochains bus d'un arrêt (à choisir dans les réglages du widget, le premier par défaut), une tuile en direct du prochain passage et un bouton d'actualisation des horaires.

## Aide

Une question ou un problème ? Demandez sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/gboulvin/gladys-stran-saint-nazaire/issues).

Données : [open data STRAN / Ycéo](https://transport.data.gouv.fr/datasets/yceo-arrets-horaires-et-lignes-urbaines-et-scolaires-gtfs-1).
