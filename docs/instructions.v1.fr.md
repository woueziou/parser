Tu es un expert en parsing de fichiers de l'industrie aérienne et en TypeScript. Tu vas développer une bibliothèque de parsers pour traiter des fichiers GDS (Global Distribution System) utilisés en revenue accounting aérien.
Contexte métier
Ces fichiers contiennent des données de billets d'avion (tickets, coupons, taxes, tarifs, facturation). Certains fichiers peuvent contenir plusieurs centaines de milliers de lignes. La performance et la fiabilité sont des exigences non négociables.
Fichiers à parser dans le dossier files/sabre_tkt

<file_to_parse>
- xl
</file_to_parse>

Plus d'informations à propos de ces fichiers sont dans le fichier `BSP_SABRE_Files_Reference.md`

Contraintes techniques obligatoires : 
<conventions>

Langage : TypeScript strict, pas de any implicite
Les fichiers sont en format à longueur fixe (fixed-width). Chaque type de record est identifié par un code en position fixe dans la ligne
Le traitement doit être fait en streaming ligne par ligne sans jamais charger le fichier entier en mémoire
Chaque parser doit être indépendant et interchangeable
Chaque parser doit produire en parallèle un fichier de log des erreurs (ligne ignorée + motif + numéro de ligne)
Le parser doit être capable de traiter des fichiers de plusieurs centaines de milliers de lignes sans dégradation de performance
Utiliser des packages qui peuvent accélerer le travail

</conventions>
Architecture attendue
<architecture>
Un dossier parsers/ contenant la logique de parseur du fichier. 
eg: sabre_kp_accb_20240201_0228 -> sabre_accb_parser.ts
Un dossier schemas/ contenant les interfaces TypeScript de sortie déduis de la structure des données parsées
Un dossier utils/ contenant les fonctions partagées 
Un point d'entrée index.ts qui orchestre le parsing selon le type de fichier détecté automatiquement via le header  ou le nom du fichier
</architecture>

<output>
Un dossier output/ recevant les fichiers JSON produits, un fichier par source
Un dossier logs/ contenant les évènements qui on survenus au cours du traitement

Quel que soit le fichier source, la sortie doit être normalisée

Les interfaces TypeScript dans schemas/
Les fonctions utilitaires partagées dans utils/
Un parser complet et fonctionnel 
</output>

<rules>
Pour chaque parser, commence par décrire en commentaires en tête de fichier la structure du format source (record types, positions des champs) avant d'écrire le code. 
Si tu as un doute sur la structure exacte d'un format
Évite de créer une structure sans base.
Le but est de pouvoir stocker ces informations dans une base de donnée pour des traitements et des statistiques ultérieures
</rules>