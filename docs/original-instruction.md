Tu es un expert en parsing de fichiers de l'industrie aérienne et en TypeScript. Tu vas développer une bibliothèque de parsers pour traiter des fichiers GDS (Global Distribution System) utilisés en revenue accounting aérien.
Contexte métier
Ces fichiers contiennent des données de billets d'avion (tickets, coupons, taxes, tarifs, facturation). Certains fichiers peuvent contenir plusieurs centaines de milliers de lignes. La performance et la fiabilité sont des exigences non négociables.
Fichiers à parser
<file_to_parse>
- xl
- asr
- flow_vcr
- xo_csv
- xo_summary
- accb 
- accb_nobill
- emd_used 
- fee_coll
- fee_ovrd
- flown_vcr_exception_file
- purge_vcr
- emd_purge
- daily_exchcnt
- mthly_exchcnt
</file_to_parse>

Plus d'informations à propos de ces fichiers sont dans le fichier `BSP_SABRE_Files_Reference.md`

Contraintes techniques obligatoires

Langage : TypeScript strict, pas de any implicite
Les fichiers sont en format à longueur fixe (fixed-width). Chaque type de record est identifié par un code en position fixe dans la ligne
Le traitement doit être fait en streaming ligne par ligne avec Node.js Streams ou ReadLine — jamais charger le fichier entier en mémoire
Chaque parser doit être indépendant et interchangeable
La sortie de chaque parser doit être un flux de objets JSON conformes à un schéma TypeScript défini, un objet par billet (regroupant ses coupons et taxes)
Chaque parser doit produire en parallèle un fichier de log des erreurs (ligne ignorée + motif + numéro de ligne)
Les parsers doivent être capables de traiter des fichiers de plusieurs centaines de milliers de lignes sans dégradation de performance

Architecture attendue

Un dossier parsers/ contenant la logique de parseur du fichier. 
eg: sabre_kp_accb_20240201_0228 -> sabre_accb_parser.ts
Un dossier schemas/ contenant les interfaces TypeScript de sortie (Ticket, Coupon, Tax, Flight, etc.)
Un dossier utils/ contenant les fonctions partagées (lecture de champ fixed-width, validation de numéro de billet IATA, conversion de date, etc.)
Un point d'entrée index.ts qui orchestre le parsing selon le type de fichier détecté automatiquement via le header record
Un dossier output/ recevant les fichiers JSON produits, un fichier par source

Schéma JSON de sortie unifié
Quel que soit le fichier source, la sortie doit être normalisée dans ce format :
{
  ticketNumber: string,         // 13 caractères
  source: string,               // 'SABRE' | 'GALILEO' | 'AMADEUS' | 'ARC'
  passengerName: string,
  issueDate: string,            // ISO 8601
  issuingAirline: string,       // code IATA 2 lettres
  issuingAgent: string,         // numéro IATA agence
  currency: string,             // ISO 4217
  fareAmount: number,
  taxAmount: number,
  totalAmount: number,
  formOfPayment: string,
  status: string,               // ACTIVE | VOID | REFUNDED | EXCHANGED
  coupons: [
    {
      couponNumber: number,     // 1 à 4
      flightNumber: string,
      airline: string,
      origin: string,           // code IATA aéroport
      destination: string,
      departureDate: string,    // ISO 8601
      departureTime: string,    // HH:MM
      bookingClass: string,
      fareBasis: string,
      status: string            // O | F | V | R | E | A | L | S
    }
  ],
  taxes: [
    {
      couponNumber: number,
      taxCode: string,
      taxAmount: number,
      currency: string
    }
  ],
  sourceFile: string,
  importedAt: string            // ISO 8601
}
Si le format de données en sortie ne peut être fourni, tu dois quand même trouver un pattern pour ce fichier pour une uniformisation ultérieure

Ce que tu dois produire

Les interfaces TypeScript dans schemas/
Les fonctions utilitaires partagées dans utils/
Un parser complet et fonctionnel pour chaque fichier listé
Un fichier README.md documentant comment lancer chaque parser, le format d'entrée attendu, et le format de sortie

Important
Pour chaque parser, commence par décrire en commentaires en tête de fichier la structure du format source (record types, positions des champs) avant d'écrire le code. Si tu as un doute sur la structure exacte d'un format, indique-le explicitement dans un commentaire TODO plutôt que d'inventer une structure.
Le but est de pouvoir stocker ces informations dans une base de donnée pour des traitements et des statistiques ultérieures