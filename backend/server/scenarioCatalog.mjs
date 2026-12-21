/**
 * Katalog schválených odpovědí scénářů pro serverovou validaci
 * významu (P1-03) — GENEROVANÝ SOUBOR, needitovat ručně.
 * Zdroj: klientská data src/data/scenarios/*.ts; přegenerovat
 * skriptem backend/scripts/generate-scenario-catalog.mjs.
 * Klient posílá jen scenarioId/stepId/optionIndex, text
 * schválené odpovědi si server bere odsud.
 */
export const APPROVED_REPLIES = {
  "alergie": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Řekni mu, co se stalo.",
      "Dobře, že to říkáš. Zavolej nahlas na někoho dospělého.",
      "Jídlo mu nedávej. Zůstaň u něj."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. Zůstaň u něj a poslouchej mě.",
      "Dobře. I tak ho sleduj dál.",
      "To nevadí. Poslouchej jeho dýchání."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Zůstaň u něj a poslouchej mě.",
      "Dobře. Sleduj ho dál.",
      "To nevadí. Sleduj jeho obličej a dýchání."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "bezvedomi": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u něj.",
      "To nevadí. Rozhlédni se kolem sebe.",
      "Netřes s ním. To by mu mohlo ublížit."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. Sleduj dýchání dál.",
      "Dobře, že jsi to řekl/a. Poslouchej mě a dělej přesně to, co ti řeknu.",
      "To nevadí. Pomůžu ti se podívat."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Řekni mu, co se stalo, a zůstaňte spolu.",
      "Dobře. Zůstaň u toho člověka a poslouchej mě.",
      "To nevadí. Zavolej nahlas, jestli tě někdo slyší."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "bourka": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň uvnitř.",
      "Dobře, že to říkáš. Jdi dál od vody.",
      "Přes vodu nechoď. Proud je nebezpečný."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. Jdi nahoru a pryč od vody.",
      "Dobře. I tak zůstaň uvnitř.",
      "To nevadí. Podívej se z okna."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Drátu se nedotýkej a drž se dál.",
      "Dobře. Zůstaň uvnitř.",
      "To nevadí. Zůstaň uvnitř a dál od oken."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "cizinec-odvoz": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u lidí.",
      "Dobře, že to říkáš. Jdi pryč od auta, k lidem.",
      "Nenastupuj. Ani když zná tvoje jméno."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že to říkáš. Zůstaň u lidí.",
      "Dobře. Řekni to hned někomu dospělému.",
      "To nevadí. Rozhlédni se, jestli auto vidíš."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Řekni mi ji.",
      "To nevadí. Hlavní je, že jsi u lidí.",
      "To nevadí. Zůstaň u lidí."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "cizinec": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň dál od dveří.",
      "Dobře, že to říkáš. Neotvírej a jdi dál od dveří.",
      "Dveře neotvírej. Cizím lidem se neotvírá."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že to říkáš. Neotvírej.",
      "Dobře. I tak neotvírej.",
      "To nevadí. Poslouchej z dálky."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře. Zůstaňte spolu a neotvírejte.",
      "Dobře. Zůstaň uvnitř a poslouchej mě.",
      "To nevadí. Zůstaň dál od dveří."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "dite-samo-doma": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň uvnitř.",
      "To nevadí. Neotvírej a jdi dál od dveří.",
      "Dveře neotvírej. Zůstaň uvnitř."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi zavolal/a. Neotvírej a buď potichu.",
      "To je v pořádku. Bát se můžeš.",
      "To nevadí. Zůstaň uvnitř a poslouchej."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Tomu dospělému zavolej.",
      "To nevadí. Zůstaň uvnitř a poslouchej mě.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "dusi-se": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Řekni mu, co se stalo.",
      "Dobře, že to říkáš. Zavolej nahlas na někoho dospělého.",
      "Pití mu nedávej. Nic do pusy nepatří."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. Kašel je dobrá zpráva.",
      "Dobře, že jsi to řekl/a. Poslouchej mě a dělej přesně to, co ti řeknu.",
      "To nevadí. Podívej se, jestli kašle."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Sleduj ho dál a řekni mi každou změnu.",
      "Dobře, že to říkáš. Poslouchej mě a dělej přesně to, co ti řeknu.",
      "To nevadí. Sleduj jeho dýchání a řekni mi, co vidíš."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "kousnuti": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň dál od něj.",
      "Dobře, že to říkáš. Odejdi kousek dál.",
      "Psa neodháněj. Odejdi dál od něj."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. Tlak na ránu je teď nejdůležitější.",
      "Dobře. Ránu nech ošetřit od dospělého.",
      "To nevadí. Podívej se na ránu."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře. Řekni mu, co se stalo, a zůstaň dál od psa.",
      "Dobře. Zůstaň dál od psa.",
      "To nevadí. Zůstaň dál od psa."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "krvaceni": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u něj.",
      "Dobře, že to říkáš. Na nůž nesahej.",
      "Na nůž nesahej. Mohl by tě říznout."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. Tlak na ránu je teď nejdůležitější.",
      "Dobře. I tak drž kapesník na ráně.",
      "To nevadí. Podívej se na ránu a řekni mi, co vidíš."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Mluv na něj dál a drž kapesník.",
      "Dobře, že to říkáš. Drž kapesník a poslouchej mě.",
      "To nevadí. Zkus na něj promluvit."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "nehoda": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň na chodníku.",
      "Dobře, že to říkáš. Nejdřív musíš na chodník.",
      "Na silnici nechoď. Nejdřív musíš do bezpečí."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. Mluv na něj z chodníku.",
      "Dobře, že jsi to řekl/a. Zůstaň na chodníku a poslouchej mě.",
      "To nevadí. Zavolej na něj z chodníku."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Zůstaň na chodníku a řekni mi, kde krvácí.",
      "Dobře. I tak zůstaň na chodníku.",
      "To nevadí. Podívej se z chodníku a řekni mi, co vidíš."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "otrava": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Řekni mu, co se stalo.",
      "Dobře, že to říkáš. Zavolej nahlas na někoho dospělého.",
      "Pití mu nedávej a zvracení nevyvolávej."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Výborně. Obal si nech u sebe.",
      "Dobře, že to říkáš. Nic mu nedávej jíst ani pít.",
      "To nevadí. Rozhlédni se, jestli někde leží obal."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Zůstaň u něj a poslouchej mě.",
      "Dobře, že to říkáš. Mluv na něj a poslouchej mě.",
      "To nevadí. Sleduj ho a řekni mi každou změnu."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "plyn": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň venku.",
      "Dobře, že to říkáš. Nejdřív musíš ven.",
      "Světlo nezapínej. Nic elektrického se nezapíná."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. To je důležité vědět.",
      "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.",
      "To nevadí. Zůstaň venku a rozhlédni se."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Jdi kousek dál od domu.",
      "Dobře. I tak zůstaň venku.",
      "To nevadí. Zůstaň venku dál od domu."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "popalenina": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň dál od konvice.",
      "Dobře, že to říkáš. Jdi kousek dál.",
      "Na konvici nesahej. Mohla by tě opařit."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. Ruku budeme chladit.",
      "Dobře, že jsi to řekl/a. Zůstaň u něj a poslouchej mě.",
      "To nevadí. Podívej se, kde je kůže červená."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "To je v pořádku. Mluv na něj klidně a chlaď dál.",
      "Dobře. Zůstaň u něj.",
      "To nevadí. Zůstaň u něj a sleduj ho."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "porezani": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u něj.",
      "Dobře, že to říkáš. Na nůž nesahej.",
      "Na nůž nesahej. Mohl by tě říznout."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. Tlak na ránu je teď nejdůležitější.",
      "Dobře. I tak drž kapesník na ráně.",
      "To nevadí. Podívej se na prst."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Ať si sedne a ty drž kapesník.",
      "Dobře. Drž kapesník dál.",
      "To nevadí. Zeptej se ho, jak mu je."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "pozar": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň venku.",
      "Dobře, že to říkáš. Nejdřív musíš ven.",
      "Pro věci se dovnitř nechodí. Nejdřív musíš ven."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. To je důležité vědět.",
      "Dobře, že jsi to řekl/a. Ty dovnitř nechoď.",
      "To nevadí. Zůstaň venku a rozhlédni se, kdo je venku s tebou."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Zůstaň dál od domu.",
      "Dobře. I tak zůstaň venku.",
      "To nevadí. Zůstaň venku, tam jsi v bezpečí."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "rodic-nedoma": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň dál.",
      "Dobře, že to říkáš. Jdi kousek dál.",
      "Střepy rukama neuklízej. Mohl by ses říznout."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. Na vodu ani zásuvky nesahej.",
      "Dobře. Na střepy nesahej.",
      "To nevadí. Podívej se z dálky."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Tomu dospělému to řekni.",
      "To nevadí. Zůstaň, kde jsi, a poslouchej mě.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "sikana": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u lidí.",
      "Dobře, že to říkáš. Jdi pryč od něj, k lidem.",
      "Za ním nechoď. Jdi k lidem a řekni to dospělému."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi zavolal/a. Zůstaň u lidí.",
      "Dobře. I tak to řekni někomu dospělému.",
      "To nevadí. Jdi k lidem a řekni to někomu dospělému."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Když to nepomůže, řekni to dalšímu dospělému.",
      "Dobře, že to říkáš. Řekni to prvnímu dospělému, kterého uvidíš.",
      "To nevadí. Řekni to někomu dospělému ve škole nebo doma."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "topi-se": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň na břehu.",
      "Dobře, že to říkáš. Jdi dál na břeh.",
      "Do vody neskákej. Zůstaň na břehu."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. Zůstaň na břehu.",
      "Dobře. Zůstaň u něj na břehu.",
      "To nevadí. Rozhlédni se po vodě i po břehu."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Mluv na něj dál.",
      "Dobře, že to říkáš. Poslouchej mě a dělej přesně to, co ti řeknu.",
      "To nevadí. Podívej se, jestli se mu zvedá hrudník."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "uraz": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň na chodníku.",
      "Dobře, že to říkáš. Nejdřív musíš na chodník.",
      "Pro kolo na silnici nechoď. Nejdřív musíš do bezpečí."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. Mluv na něj dál.",
      "Dobře, že jsi to řekl/a. Zůstaň u něj a poslouchej mě.",
      "To nevadí. Zkus na něj promluvit a pak mi řekni, jestli odpověděl."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Drž kapesník na ráně a nepouštěj.",
      "Dobře. Drž kapesník na ráně a sleduj to.",
      "To nevadí. Podívej se na koleno a řekni mi, co vidíš."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "vloupani": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň schovaný/á a potichu.",
      "Dobře, že to říkáš. Nechoď k němu a schovej se.",
      "Nechoď se dívat. Schovej se a buď potichu."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že to říkáš. Buď potichu.",
      "Dobře. I tak zůstaň, kde jsi.",
      "To nevadí. Poslouchej potichu."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře. Řekni mi, jak vypadá, a zůstaň schovaný/á.",
      "Dobře. Zůstaň schovaný/á a potichu.",
      "To nevadí. Zůstaň, kde jsi."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "zachvat": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u něj.",
      "Dobře, že to říkáš. Tvrdé věci dáme dál.",
      "Nic mu do pusy nedávej. To by mu ublížilo."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. Sleduj čas a zůstaň u něj.",
      "Dobře. Zůstaň u něj a sleduj dýchání.",
      "To nevadí. Podívej se, jestli se tělo hýbe."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Výborně. Zůstaň u něj.",
      "Dobře, že to říkáš. Poslouchej mě a dělej přesně to, co ti řeknu.",
      "To nevadí. Podívej se, jestli se mu zvedá hrudník."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "zlomenina": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u něj.",
      "To nevadí. Rozhlédni se kolem sebe.",
      "Nevstávejte. S nohou se nehýbe."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře, že jsi to řekl/a. S nohou nehýbejte.",
      "Dobře. I tak s nohou nehýbejte.",
      "To nevadí. Neptej se ho, ať nohou hýbe."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře, že to říkáš. Přitlač na ránu čistý kapesník.",
      "Dobře. Zůstaň u něj.",
      "To nevadí. Podívej se a řekni mi, co vidíš."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  },
  "ztraceny": {
    "co": [
      "Dobře, rozumím. Děkuji, že jsi zavolal/a.",
      "Dobře. Řekni mi ještě přesněji, co vidíš.",
      "To nevadí. Nevím je v pořádku. Podívej se kolem a řekni mi, co vidíš."
    ],
    "co-vidis": [
      "Dobře, to mi pomáhá. Děkuji.",
      "Dobře, to mi pomáhá. Děkuji.",
      "To nevadí. Zůstaň v klidu a poslouchej mě."
    ],
    "bezpeci": [
      "Dobře. Zůstaň u lidí.",
      "Dobře, že to říkáš. Zůstaň na místě.",
      "Cestu sám/sama nehledej. Zůstaň na místě."
    ],
    "bezpeci-pokyn": [
      "Výborně. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Dobře, že to říkáš. Zůstaň, kde jsi, a řekni mi přesně, kde jsi."
    ],
    "kde": [
      "Děkuji, místo mám zapsané.",
      "Děkuji, místo mám zapsané.",
      "To nevadí. Rozhlédni se a řekni mi, co vidíš kolem sebe."
    ],
    "kde-popis": [
      "Děkuji, to mi pomáhá místo najít.",
      "Děkuji, to mi pomáhá místo najít.",
      "To nevadí. Zůstaň na místě a nech telefon zapnutý."
    ],
    "stav": [
      "Dobře. Tomu to můžeš říct.",
      "Dobře, že to říkáš. Zůstaň na místě.",
      "To nevadí. Rozhlédni se pomalu kolem."
    ],
    "pokyn-a": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-b": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "pokyn-nevim": [
      "Dobře. Přesně tak.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "To nevadí. Řekni mi, co se děje, a poradím ti jinak."
    ],
    "zmena": [
      "Dobře. Zůstaň na místě a zamávej na něj.",
      "Dobře, že to říkáš. Zůstaň na místě, jsem tu s tebou.",
      "To nevadí. Rozhlédni se pomalu kolem."
    ],
    "uklidneni": [
      "Výborně. Jsi statečný/á, že jsi zavolal/a.",
      "To je v pořádku, bát se můžeš. Jsem tu s tebou a nikam nespěcháme.",
      "Ještě nezavěšuj. Zůstaň se mnou na telefonu, dokud ti neřeknu."
    ]
  }
};

/** Schválená odpověď pro krok scénáře, nebo null (neznámé ID). */
export function approvedReplyFor(scenarioId, stepId, optionIndex) {
  if (typeof scenarioId !== "string" || typeof stepId !== "string") return null;
  if (!Number.isInteger(optionIndex) || optionIndex < 0) return null;
  const replies = APPROVED_REPLIES[scenarioId]?.[stepId];
  if (!Array.isArray(replies) || optionIndex >= replies.length) return null;
  return replies[optionIndex];
}
