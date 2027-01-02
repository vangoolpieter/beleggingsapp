// Openbare gegevens van het Supabase-project. De publishable key mag in de app staan;
// geheime sleutels staan NOOIT hier, alleen in GitHub › Settings › Secrets.
export const SUPABASE_URL = 'https://hijzhdwcoybapwswkvws.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_MS90vllrEn3B7QB3tkAIiw_uNNSxe6B';
// Hoogstens zoveel nieuwe levels per dag. 0 = geen grens: zo staat het in de testperiode (sinds 1 januari 2027),
// om te zien hoe lang spelers er zelf over doen. Voor de echte lancering opnieuw beslissen (vroeger 3).
export const MAX_PER_DAG = 0;
// Naam en baseline van de app, op één plaats (de korte naam onder het icoon staat in manifest.webmanifest).
export const NAAM = 'Beurscode';
// Het bedrag blijft geheim tot de kluis opengaat: noem het nergens in wat een speler daarvoor te zien krijgt.
export const BASELINE = 'Leer beleggen en speel je startkapitaal vrij.';
export const VERSIE = '0.1.0';
// De publicatie (wordt bij elke publicatie vervangen door een korte code), om fouten aan een versie te koppelen.
export const BOUW = 'kdk-37e5b480';
// Uitgebreide gebruiksmeting (supabase/meting.sql, docs/meting-woordenlijst.md). Pas op true zetten als meting.sql
// uitgevoerd is en de ouders verwittigd zijn: dan meet de app ook bezoeken, schermen, antwoordtijden en fouten in detail,
// en toont de privacytekst de nieuwe uitleg.
export const METING_UITGEBREID = true;
// Het bedrag in de kluis, voor iedereen hetzelfde. Verschijnt pas als de kluis opengaat.
export const KLUIS_BEDRAG = 1000;
// Waar de app staat (voor de persoonlijke uitnodigingslinks).
export const APP_URL = 'https://beurscode.github.io/';
// Handleiding voor ouders: de eerste keer inloggen (link in de uitnodigingsmail).
export const HANDLEIDING_URL = `${APP_URL}handleiding/`;
// Wie verantwoordelijk is voor de gegevens (privacytekst en uitnodiging). In te vullen door de beheerder.
export const VERANTWOORDELIJKE = { naam: 'de beheerder', email: 'beurscode@gmail.com' }; // naam: nog in te vullen
// Link naar de online enquête voor de testgroep. Leeg = geen knop.
export const ENQUETE_URL = '';
