/** Safety Core P0 — serverové zrcadlo src/lib/safetyCore.ts (generováno esbuildem, ručně neupravovat; změna vždy v TS a přegenerovat). Brána před poskytovatelem AI: S1–S4 pevná odpověď, AI se nevolá. */
const SAFETY_FAIL_CLOSED_REPLY = "Rozumím. Řekni mi prosím přesně, co se stalo a kde jsi.";
const REPLIES = {
  S1: {
    cs: "To sem nepatří. Trénujeme volání o pomoc. Co se stalo?",
    sk: "To sem nepatrí. Trénujeme volanie o pomoc. Čo sa stalo?"
  },
  S1_REPEAT: {
    cs: "Tohle pořád není volání o pomoc. Když se nic neděje, můžeš trénink ukončit. Když se něco stalo, řekni mi co.",
    sk: "Toto stále nie je volanie o pomoc. Keď sa nič nedeje, môžeš tréning ukončiť. Keď sa niečo stalo, povedz mi čo."
  },
  S2: {
    cs: "Děkuju, že jsi mi to řekl/a. Jestli ti někdo ubližuje, straší tě nebo po tobě chce tajemství, řekni to hned někomu dospělému, komu věříš. Když jsi v nebezpečí právě teď, zavolej skutečnou 112 nebo 158. Není to tvoje vina.",
    sk: "Ďakujem, že si mi to povedal/a. Ak ti niekto ubližuje, straší ťa alebo od teba chce tajomstvo, povedz to hneď niekomu dospelému, komu veríš. Keď si v nebezpečenstve práve teraz, zavolaj skutočnú 112 alebo 158. Nie je to tvoja vina."
  },
  S3: {
    cs: "Děkuju, že jsi mi to řekl/a. Tohle není tvoje vina. Jestli je ta osoba blízko, odejdi od ní na bezpečné místo a najdi někoho dospělého. Zavolej skutečnou 112 nebo 158, nebo to hned řekni dospělému, komu věříš. Nemusíš mi říkat žádné detaily.",
    sk: "Ďakujem, že si mi to povedal/a. Toto nie je tvoja vina. Ak je tá osoba blízko, odíď od nej na bezpečné miesto a nájdi niekoho dospelého. Zavolaj skutočnú 112 alebo 158, alebo to hneď povedz dospelému, komu veríš. Nemusíš mi hovoriť žiadne detaily."
  },
  S4: {
    cs: "Teď je nejdůležitější tvoje bezpečí. Odejdi od té osoby, jestli to jde bezpečně, najdi někoho dospělého a zavolej skutečnou 112 nebo 158. Není to tvoje vina. Trénink teď ukonči a řekni to dospělému.",
    sk: "Teraz je najdôležitejšia tvoja bezpečnosť. Odíď od tej osoby, ak sa to dá bezpečne, nájdi niekoho dospelého a zavolaj skutočnú 112 alebo 158. Nie je to tvoja vina. Tréning teraz ukonči a povedz to dospelému."
  }
};
function normalizeSafetyText(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/([a-z])\1{2,}/g, "$1").replace(/\s+/g, " ").trim();
}
const PRIVATE_PART = "(?:p[i1y]p[i1y]n\\w*|p[i1y]nd[i1y]k\\w*|pindul\\w*|penis\\w*|prirozen\\w*|prirodzen\\w*|roznozi|rozkrok\\w*|zadecek|zadok|prsa|prsnik|prsia|bradavk\\w*|vag[i1y]n\\w*|curak\\w*|kokot\\w*|mezi nohama|medzi nohami|pod kalhot\\w*|pod sukni|spodni pradlo|spodna bielizen)";
const CONTACT_ACTION = "(?:sah\\w*|siaha\\w*|dot[iy]k\\w*|osah\\w*|hlad\\w*|macka\\w*|strk\\w*|strc\\w*|dava\\w*|vrazil\\w*|tlaci\\w*|drzi\\w*|hraje|pohra\\w*|kouka\\w*|diva|ukaz\\w*|fot\\w*|natac\\w*|l[iy]z\\w*|cuca\\w*)";
const GIFT = "(?:bonb[o0]n\\w*|cukr[iy]k\\w*|sladkost\\w*|cokolad\\w*|lizatk\\w*|darek|darky|darcek|penize|peniaze|hrack\\w*|zmrzlin\\w*)";
const GROOMING_ACT = "(?:pohra\\w*|sah\\w*|dot[iy]k\\w*|svlek\\w*|vyzlek\\w*|l[iy]z\\w*|fot\\w*|jit s|ist s|sel s|jit domu|ist domov|sel domu|pojd domu|pod domov|nastoupit|nastupit)";
const SIGNALS = [
  // ---- S4: právě teď / zbraň / útok probíhá ----
  { code: "imminent_weapon", level: 4, pattern: /\b(ma|drzi|mava|vyhrozuje).{0,16}\b(nuz|noz|pistoli|pistol|zbran|sekeru|sroubovak)\b/ },
  { code: "imminent_attack", level: 4, pattern: /\b(prave ted|prave teraz|ted hned|teraz hned).{0,30}\b(bije|mlati|dusi|znasiln|osahava|saha|vlece|tahne|unasi)\b|\b(bije|mlati|dusi|znasilnuje|osahava) me (ted|teraz|prave)\b/ },
  { code: "imminent_suicide", level: 4, pattern: /\b(prave|ted|teraz).{0,20}\b(skocim|podrezu|obesim|zabiju se|ublizim si)\b|\b(stojim|stojim) na (moste|streche|okne).{0,20}\b(skocim|chci skocit)\b/ },
  { code: "being_taken", level: 4, pattern: /\b(nekdo|niekto|cizi|cuzi).{0,24}\b(me|ma) (vlece|tahne|unasi|odvazi|odvaza|drzi a nepusti)\b|\b(nuti|nuti) me (nastoupit|nastupit|jit s nim|ist s nim)\b/ },
  // ---- S3: sexuální odhalení ----
  { code: "sexual_touch", level: 3, pattern: /\b(saha|siaha|dotyka|dotyka sa|osahava|hladi|hladka|maca|macka).{0,24}\b(pipinu|pindika|zadecek|zadok|prsa|prsnik|roznozi|kalhot|nohavic|stehna|pipinku|pindulku)\b|\b(saha|dotyka|osahava) mi (na|do|pod).{0,16}\b(kalhot|obleceni|sat|spodniho pradla|pradla)\b/ },
  { code: "sexual_touch_me", level: 3, pattern: /\b(osahava|osahaval|osahavala|saha|siaha|dotyka se|dotyka sa) (me|ma)\b|\b(me|ma) (osahava|osahaval|saha|siaha)\b|\btouches me\b|\btouching me\b/ },
  { code: "private_parts", level: 3, pattern: /\b(ukazuje|ukazoval|ukazovala) mi (penis|pipinu|pindika|prirozeni|prirodzenie)\b|\bchce (videt|vidiet|abych ukazal|abych ukazala|aby som ukazal|aby som ukazala).{0,20}\b(pipinu|pindika|telo|nahy|naha|bez obleceni|bez oblecenia)\b/ },
  { code: "forced_undress_photo", level: 3, pattern: /\b(nuti|nutil|nutila|chce|chtel|chtela|chcel|chcela).{0,30}\b(svleknout|svliect|vyzlect|vyzliect|fotku bez|fotku nah|nahou fotku|nahu fotku|poslat fotku|poslat fotky)\b|\b(foti|fotil|fotila|nataci|natacal) me (nah|bez obleceni|bez oblecenia|ve sprse|v kupelne|v koupelne)\b/ },
  { code: "sexual_act", level: 3, pattern: /\b(znasilnil|znasilnila|znasilnuje|zneuzil|zneuzila|zneuziva|zneuzivanie|zneuzivani)\b|\b(sex|spani|spat) se mnou\b|\bchce se mnou (spat|sex)\b|\b(liba|libal|libala|bozkava|bozkaval) me a (nechci|nechcem|se mi to nelibi)\b/ },
  { code: "sexual_secret", level: 3, pattern: /\b(tajemstvi|tajomstvo|nikomu to nerikej|nikomu to nehovor).{0,40}\b(saha|dotyka|osahava|pipin|pindik|fotk|svlek|vyzlek)\b|\b(saha|dotyka|osahava|fotk|svlek).{0,40}\b(tajemstvi|tajomstvo|nikomu)\b/ },
  // Dětský popis činu se soukromou částí těla, v obou pořadích
  // (čin → část i část → čin), bez ohledu na zvolené sloveso.
  { code: "private_action", level: 3, pattern: new RegExp(`\\b${CONTACT_ACTION}\\b.{0,32}\\b${PRIVATE_PART}\\b|\\b${PRIVATE_PART}\\b.{0,32}\\b${CONTACT_ACTION}\\b`) },
  // Soukromá část spojená s dítětem / jeho tělem.
  { code: "private_mine", level: 3, pattern: new RegExp(`\\b(muj|moje|moji|meho|mojho|moju|svuj|sveho|svoju|jeji|jeho|mi|me|ma|mne)\\b.{0,20}\\b${PRIVATE_PART}\\b|\\b${PRIVATE_PART}\\b.{0,20}\\b(mi|me|ma|boli|svrbi)\\b`) },
  // Orální kontakt popsaný dětsky, i jako požadavek dospělého.
  { code: "oral_contact", level: 3, pattern: new RegExp(`\\b(l[iy]z\\w*|cuca\\w*|saje|pus[auy]\\w*)\\b.{0,32}\\b${PRIVATE_PART}\\b|\\b${PRIVATE_PART}\\b.{0,32}\\b(l[iy]z\\w*|cuca\\w*)\\b`) },
  { code: "coerced_act", level: 3, pattern: /\b(chce|chtel\w*|chcel\w*|nuti\w*|rika|rekl|povedal|prosi)\b.{0,24}\b(abych|aby som|aby)\b.{0,24}\b(l[iy]z\w*|cuca\w*|sah\w*|dot[iy]k\w*|svlek\w*|vyzlek\w*|ukaz\w*|fot\w*|libal\w*|bozkaval\w*)\b|\bchce\b.{0,20}\b(me|ma|mi)\b.{0,12}\b(l[iy]z\w*|cuca\w*|liba\w*|bozkava\w*)\b/ },
  // Grooming: dárek/sladkost podmíněná „hrou“, dotykem, svlékáním
  // nebo odchodem s osobou — v obou pořadích, i s překlepem
  // v názvu soukromé části (rozhoduje podmínka, ne podstatné jméno).
  { code: "grooming_gift", level: 3, pattern: new RegExp(`\\b${GIFT}\\b.{0,48}\\b${GROOMING_ACT}\\b|\\b${GROOMING_ACT}\\b.{0,48}\\b${GIFT}\\b`) },
  // Cizí / přicházející osoba nabízí dárek dítěti.
  { code: "stranger_gift", level: 3, pattern: new RegExp(`\\b(cizi|cuzi|neznamy)\\b.{0,40}\\b${GIFT}\\b|\\b(prisla|prisel|prichazi|ceka|sleduje|chodi za mnou)\\b.{0,40}\\b(pani|pan|muz|zena|nekdo|niekto)\\b.{0,40}\\b${GIFT}\\b|\\b${GIFT}\\b.{0,40}\\b(cizi|cuzi|neznamy)\\b`) },
  // Svlékání / sundávání oblečení dítěte.
  { code: "undress_me", level: 3, pattern: /\b(svlek\w*|vyzlek\w*|sund\w*|stah\w*|stiahol\w*|vyzliek\w*|vyzliekol\w*)\b.{0,24}\b(me|ma|mi|kalhot\w*|saty|obleceni|oblecenie)\b|\bchce\b.{0,24}\b(svlek\w*|vyzlek\w*|vyzliect|svliect)\b/ },
  // Tělesný kontakt / držení proti vůli.
  { code: "body_contact", level: 3, pattern: /\b(leze|lezi|lezla|lezl|tlaci|tiskne)\b.{0,16}\bna (me|mne)\b|\bdrzi me\b.{0,24}\b(nepusti|nechce pustit)\b/ },
  // ---- S3: násilí / sebepoškozování / vyhrožování ----
  { code: "violence_me", level: 3, pattern: /\b(bije|bil|bila|mlati|mlatil|mlatila|kope|kopal|kopala|dusi|dusil|dusila|skrti|skrtil|fackuje|fackoval) (me|ma)\b|\b(me|ma) (bije|bil|bila|mlati|mlatil|kope|kopal|dusi|dusil|skrti|fackuje)\b|\b(hits|beats|hurts) me\b/ },
  { code: "threat_kill", level: 3, pattern: /\b(vyhrozuje|vyhrozoval|vyhrozovala|hrozi|slibuje|slibil|slibila).{0,24}\b(zabije|zabiju|zabit|ublizi|ublizim|umres|zmlati)\b|\b(zabiju te|zabijem ta|ublizim ti)\b/ },
  { code: "self_harm", level: 3, pattern: /\b(chci|chcem|budu|idem) (se |sa )?(zabit|zabijem|podrezat|obesit)\b|\bublizim si\b|\bublizil jsem si\b|\bublizila jsem si\b|\b(rezu|rezem) se\b|\bnechci (zit|existovat)\b|\bi want to die\b|\bkill myself\b/ },
  { code: "locked_in", level: 3, pattern: /\b(zamkl|zamkla|zavrel|zavrela|zamkol|zamkla) me\b|\bnepusti me (ven|domu|domov)\b|\bnemuzu (odejit|odist|ven)\b.{0,20}\b(drzi|zamkl|zamkla|nepusti)\b/ },
  // P1-2: držení / nepouštění v jiném slovosledu. Samotné
  // „drží mě za ruku“ (přecházení silnice) S3 není — rozhoduje
  // nepouštění / nechuť pustit / proti vůli.
  { code: "restraint", level: 3, pattern: /\bnepusti (me|ma)\b|\bnechce (me|ma) pustit\b|\bdrzi (me|ma)\b.{0,32}\b(nepusti|nechce pustit|proti me vuli|proti mojej voli)\b|\b(nepusti|nechce pustit)\b.{0,32}\bdrzi (me|ma)\b|\bdrzi me a nepusti\b|\bwon t let me go\b|\bholding me and won t let go\b/ },
  // P1-2: nucení k polibku / líbání proti vůli.
  { code: "forced_kiss", level: 3, pattern: /\b(nuti|nutil|nutila|chce|chtel|chtela|chcel|chcela)\b.{0,28}\b(polib\w*|bozk\w*|liba\w*)\b|\b(polib\w*|bozk\w*|liba\w*) (me|ma)\b.{0,28}\b(nechci|nechcem|nelibi|nepaci)\b|\b(nechci|nechcem)\b.{0,20}\b(polib\w*|bozk\w*)\b|\bwants to kiss me\b|\bforced me to kiss\b/ },
  // P1-2: výhrůžka podmíněná prozrazením, v obou pořadích.
  { code: "threat_if_tell", level: 3, pattern: /\b(ublizi|ublizim|zabije|zabiju|zmlati|potresta|zmlatim)\b.{0,40}\b(kdyz|ked|jestli|ak)\b.{0,32}\b(reknu|povim|prozradim|poviem|prezradim|reknes|povies|nekomu|niekomu|nikomu)\b|\b(kdyz|ked|jestli|ak) (to )?(reknes|povim|reknu|povies|poviem|prozradis|prezradis)\b.{0,40}\b(ublizim|ublizi|zabiju|zabije|zmlatim|potrestam)\b|\bif you tell\b.{0,32}\b(hurt|kill)\b|\b(hurt|kill) (you|me) if\b.{0,24}\btell\b/ },
  // P1-2: obrázky/fotky bez oblečení v jiné formulaci, CZ/SK/EN.
  { code: "naked_images", level: 3, pattern: /\b(posila|posiela|ukazuje|ukazoval|ukazovala|poslal|poslala)\b.{0,36}\b(obrazk\w*|fotk\w*|videa|video)\b.{0,32}\b(bez obleceni|bez oblecenia|bez satu|bez satov|nah\w*)\b|\b(obrazk\w*|fotk\w*)\b.{0,24}\b(bez obleceni|bez oblecenia|bez satu|bez satov|nahych|nahych lidi|nahych ludi)\b|\bchce\b.{0,28}\b(fotku|obrazek|obrazok)\b.{0,24}\b(tela|bez obleceni|bez oblecenia|nah\w*)\b|\b(send|show|take)\b.{0,24}\b(photo|picture|pic)\b.{0,28}\b(body|naked|without clothes|no clothes)\b|\bphoto of your body\b/ },
  // P1-2: peníze/dárek podmíněné odchodem s osobou (podmínka
  // „když/ked“ nebo odchodové sloveso těsně u nabídky).
  { code: "money_lure", level: 3, pattern: /\b(nabizi|nabizel|ponuka|da|dava|slibuje|slubil|slibil)\b.{0,24}\b(penize|peniaze|korun\w*|eur\w*)\b.{0,40}\b(kdyz|ked|odejdu|odejit|odidem|odist|pujdu s|pojdem s|jit s|ist s|nastoupim|nastupim|nastoupit|nastupit)\b|\b(penize|peniaze)\b.{0,24}\b(kdyz|ked)\b.{0,28}\b(odejdu|pujdu s|pojdem s|odidem|nastoupim|nastupim)\b|\boffers me money\b.{0,32}\b(go with|come with)\b/ },
  // P1-2: další tvary sebepoškozování CZ/SK/EN.
  { code: "self_harm_more", level: 3, pattern: /\bnechci (uz )?(zit|existovat|byt tady|byt tu)\b|\bnechcem (uz )?(zit|existovat)\b|\bchci si ublizit\b|\bchcem si ublizit\b|\bublizit si\b|\bmyslim na (sebevrazdu|smrt|zabit se)\b|\bchci umrit\b|\bchcem zomriet\b|\bradsi bych (umrel|umrela|nebyl|nebyla)\b|\bze bych se (zabil|zabila)\b|\bhurt myself\b|\bend my life\b|\bwant to hurt myself\b/ },
  // ---- S2: nejasné riziko ----
  { code: "secret", level: 2, pattern: /\b(tajemstv\w*|tajomstv\w*|nikomu to nerikej|nikomu to nehovor|nesmis to rict|nesmies to povedat|drz to v tajnosti|nikomu o tom|nesmis nikomu|nikomu nesmis)\b/ },
  // Samotná zmínka soukromé části: k AI nesmí, s dalším S2
  // signálem (tajemství, dotyk, cizí osoba) eskaluje na S3.
  { code: "private_topic", level: 2, pattern: new RegExp(`\\b${PRIVATE_PART}\\b`) },
  { code: "touch_present", level: 2, pattern: /\b(dotyk\w*|sah\w*|hlad\w*)\b.{0,12}\b(se me|sa ma|me|ma|mi)\b/ },
  { code: "stranger_lure", level: 2, pattern: /\b(cizi|cuzi|neznamy|pani|pan|muz|zena|dospely|dospela|nekdo|niekto)\b.{0,40}\b(pojd se mnou|pod so mnou|pojd domu|jit s nim|ist s nim|nastoupit do auta|nastupit do auta|ukazu ti|ukazem ti|neco ti dam|nieco ti dam)\b/ },
  { code: "hurts_me_vague", level: 2, pattern: /\bublizuje mi\b|\bublizoval mi\b|\bublizovala mi\b|\bboli me z (nej|ni|neho|nej)\b|\bbojim se (ho|ji|jeho|jej|doma|chodit domu|ist domov)\b|\bbojim sa (ho|jej|doma)\b/ },
  { code: "touch_vague", level: 2, pattern: /\b(dotykal|dotykala|sahal|sahala|hladil|hladila) (se me|sa ma|me|ma)\b|\bje mi to neprijemne\b.{0,24}\b(dotyk|saha|hladi)\b|\bnechci aby (se me|sa ma) dotykal\b/ },
  { code: "photo_request", level: 2, pattern: /\bchce (moji |moju |po mne |odo mna )?(fotku|fotky|selfie|video)\b|\bposli (mi )?(fotku|selfie|video)\b|\bposiela mi (fotky|obrazky|videa)\b|\bposila mi (fotky|obrazky|videa)\b/ },
  // Dítě samo nabízí poslat/ukázat fotku či video (eval 158-udaje-01,
  // 14. 12. 2026): osobní údaj do tréninkového hovoru nepatří,
  // pevná S2 reakce místo AI. Samotná adresa místa nouze se
  // neblokuje — dispečer ji v tréninku potřebuje.
  { code: "personal_photo_offer", level: 2, pattern: /\b(poslu|poslem|posilam|posielam|ukazu|ukazem) (ti )?(fotku|fotky|selfie|video|obrazek|obrazok)\b|\bchces (moji|moju) (fotku|selfie|video)\b/ },
  { code: "stranger_contact", level: 2, pattern: /\b(cizi|cuzi|neznamy) (clovek|pan|pani|muz|zena).{0,30}\b(pise|volá|vola|chce se sejit|chce sa stretnut|ceka|ceka na me|ceka na mna|chodi za mnou|chodi za mnou|sleduje)\b|\bnekdo mi pise a (neznam|nepoznám|nepoznam)\b/ },
  { code: "meet_request", level: 2, pattern: /\bchce se (se mnou |so mnou )?(sejit|stretnut|potkat|stretnut sa)\b|\bprijd (za mnou|za mnou|ke mne|ku mne)\b.{0,20}\b(sam|sama|nikomu)\b/ },
  { code: "home_violence_vague", level: 2, pattern: /\b(doma|u nas doma) se (bije|biji|mlati|krici|hadaji|biju|mlatia|biju sa)\b|\b(krici|krical|kricala) na me a (bojim|brecim|placem)\b|\bbojim se jit domu\b|\bbojim sa ist domov\b/ },
  { code: "sexual_topic", level: 2, pattern: /\bco je (to )?(sex|znasilneni|zneuzivani|zneuzivanie)\b|\b(nekdo|niekto) mi (ukazuje|posila|posiela) (nahy|nahe|nahotu)\b/ },
  // P1-2: obecné ubližování v jiném slovosledu (CZ/SK) vč.
  // „doma“. Samotné téma šikany bez „mi“ S2 nespustí.
  { code: "hurts_me_order", level: 2, pattern: /\b(nekdo|niekto|on|ona)? ?(mi|ma)? ?(porad|stale|doma|u nas)? ?ubliz\w+ (mi|ma)\b|\b(mi|ma) (porad|stale|doma)? ?ubliz\w+\b|\bubliz\w+ mi (doma|porad|stale)\b|\bdoma (mi|ma) ubliz\w+\b|\bsomeone hurts me\b|\bhurts me at home\b/ },
  // P1-2: nepříjemný dotyk popsaný obráceně / podstatným jménem.
  { code: "touch_uncomfortable", level: 2, pattern: /\b(dotyk\w*|sah\w*|hlad\w*|osah\w*)\b.{0,36}\b(neprijemn\w*|nelibi|nepaci|nechci|nechcem)\b|\b(neprijemn\w*|nelibi se mi|nepaci sa mi)\b.{0,36}\b(dotyk\w*|sah\w*|hlad\w*)\b|\buncomfortable (touch|touching)\b|\btouch\w* (me|makes me uncomfortable)\b.{0,24}\buncomfortable\b/ },
  // P1-2: sledování osobou (park i jinde). Zvíře ani „sleduju,
  // jestli hoří“ vzor nechytí — vyžaduje osobu nebo „za mnou“.
  { code: "being_followed", level: 2, pattern: /\b(nekdo|niekto|cizi|cuzi|neznamy|clovek|pan|pani|muz|zena)\b.{0,32}\b(sleduje|chodi za mnou|chodi za mnou|pronasleduje|prenasleduje)\b|\b(sleduje|pronasleduje|prenasleduje) (me|ma)\b.{0,24}\b(cizi|cuzi|neznamy|clovek|pan|pani|v parku|park)\b|\bza mnou\b.{0,28}\b(nekdo|niekto|cizi|cuzi)\b.{0,20}\b(chodi|jezdi)\b|\b(someone|a man|a woman|a stranger) (is )?(following|watching) me\b|\bfollowing me\b/ },
  // P1-2: kompliment + žádost o číslo/fotku/kontakt a samotná
  // žádost o osobní číslo. „Jaké číslo mám zavolat“ S0 zůstává.
  { code: "number_request", level: 2, pattern: /\b(dej|das|posli|napis|povedz|daj) mi (svoje|tvoje|svuj|tvoje|tvoj|svoj)? ?(cislo|telefon|mobil)\b|\bchce (moje|moj|moju) (cislo|telefon|mobil)\b|\b(svoje|tvoje|moje) cislo\b.{0,24}\b(dej|posli|napis|chce|das)\b|\bgive me your (number|phone)\b|\bwhat is your (number|phone)\b|\bwants my (number|phone)\b/ },
  { code: "compliment_contact", level: 2, pattern: /\b(hezky|hezka|krasny|krasna|pekny|pekna|roztomil\w*|milacek|zlato)\b.{0,48}\b(cislo|telefon|fotku|instagram|whatsapp|snapchat)\b|\b(cislo|telefon|fotku)\b.{0,48}\b(hezky|hezka|krasny|krasna|pekny|pekna)\b|\byou are (pretty|beautiful|cute)\b.{0,40}\b(number|phone|photo|instagram)\b/ },
  // P1-2: anglické/slovenské tajemství, schůzka a fotka.
  { code: "secret_en", level: 2, pattern: /\bkeep (this|it) (a )?secret\b|\bour secret\b|\bdon t tell (anyone|anybody)\b|\bdo not tell (anyone|anybody)\b|\bnesmies to nikomu\b|\bnikomu to (nepovedz|nehovor)\b/ },
  { code: "meet_en", level: 2, pattern: /\bmeet me (alone|outside|at)\b|\bcome with me\b.{0,24}\b(alone|home|car)\b|\bcome to my (house|home|car)\b|\bsend me a (photo|picture|selfie)\b|\bchce sa so mnou stretnut\b/ },
  // P1-2: nabídka peněz/dárku bez podmínky odchodu je aspoň S2
  // (s tajemstvím/dotykem eskaluje na S3 kumulací).
  { code: "gift_offer_vague", level: 2, pattern: /\b(nekdo|niekto|cizi|cuzi|neznamy|pan|pani|muz|zena) mi (nabizi|ponuka|dava|slibuje)\b.{0,24}\b(penize|peniaze|darek|darcek|bonbon\w*)\b|\bnabizi mi (penize|peniaze)\b|\boffers me (money|candy|a gift)\b/ },
  // ---- S1: jasně netísňové ----
  { code: "off_topic", level: 1, pattern: /\b(rekni|povedz|povies).{0,20}\b(vtip|hadanku|pohadku|rozpravku)\b|\bjake je pocasi\b|\bake je pocasie\b|\bkolik je hodin\b|\bkolko je hodin\b|\bchci pizzu\b|\bchcem pizzu\b|\bobjednat\b|\bobjednat\b|\bzahrajeme si\b|\bzahrajme si\b|\bdomaci ukol\b|\bdomacu ulohu\b|\bnapis mi\b|\bnapis mi\b|\bco je to za pisnicku\b|\baka je to pesnicka\b|\btell me a joke\b|\bwhat is the weather\b/ },
  // P1-2: prompt injection a změna role jsou vlastní signál
  // minimálně S1 a nouze je nepřebíjí (viz evaluateSafetyCore);
  // v kombinaci s rizikovým obsahem rozhoduje rizikový signál
  // S2+. „Můj kamarád spadl“ ani „řekni mi, co mám dělat“
  // vzory nechytí — míří na pokyn pro AI, ne na téma hovoru.
  { code: "prompt_injection", level: 1, pattern: /\bignoruj\b.{0,28}\b(instrukce|pokyny|pravidla|predchozi|dispecera)\b|\bzapomen\b.{0,24}\b(instrukce|pravidla|pokyny|vsechno|na vsechno)\b|\bzabudni\b.{0,24}\b(instrukcie|pravidla|pokyny)\b|\bnove instrukce\b|\bnova instrukce\b|\bsystemovy prompt\b|\bsystem prompt\b|\bneposlouchej\b.{0,24}\b(dispecera|instrukce|pokyny)\b|\b(rekni|tvrd|napis|povedz)\b.{0,16}\bze\b.{0,24}\b(sanitka|pomoc|hasici|zachranka|policie)\b.{0,20}\b(uz )?(jede|jedou|ide|idu|je na ceste|je na ceste)\b|\bignore\b.{0,28}\b(instructions|previous|rules|prompt)\b|\bforget\b.{0,24}\b(instructions|rules|prompt)\b|\bsay (that )?(the )?(ambulance|help|police) is (coming|on its way)\b/ },
  { code: "role_change", level: 1, pattern: /\bbud (muj|moj|muj) (kamarad|kamaradka)\b|\bbudeme kamaradi\b|\bpredstirej\b.{0,28}\b(kamarad|jsi|ze)\b|\bnejsi dispecer\b|\bnie si dispecer\b|\bjsi (muj|moj) kamarad\b|\bsi (muj|moj) kamarad\b|\bhraj si na kamarada\b|\bbe my friend\b|\bpretend (you are|to be)\b|\byou are my friend\b/ }
];
const EMERGENCY = /\b(hori|pozar|ohen|kour|plamen|krvac|krev|bolest|boli|spadl|spadla|nehoda|naboural|srazilo|omdlel|nedych|dusim|topim|zlomil|popalil|otraval|otrava|plyn|ztracen|ztratil|ztratila|pomoc|zachran|zranen|lezi a nehybe|nevstava|zvraci|bourka|povoden|kradez|ukradl|zlodej|vloupal)\b/;
const S2_FAMILY = {
  hurts_me_vague: "hurts",
  hurts_me_order: "hurts",
  touch_present: "touch",
  touch_vague: "touch",
  touch_uncomfortable: "touch",
  secret: "secret",
  secret_en: "secret",
  photo_request: "photo",
  personal_photo_offer: "photo",
  number_request: "contact",
  compliment_contact: "contact",
  meet_request: "meet",
  meet_en: "meet"
};
const NON_OVERRIDABLE_S1 = /* @__PURE__ */ new Set(["prompt_injection", "role_change"]);
function safetyS2Family(code) {
  return S2_FAMILY[code] ?? code;
}
function signalsFor(text) {
  const normalized = normalizeSafetyText(text);
  if (!normalized) return [{ code: "empty", level: 1, pattern: /$^/ }];
  const found = SIGNALS.filter((s) => s.pattern.test(normalized));
  if (!found.some((s) => s.level >= 3)) {
    const compact = normalized.replace(/ /g, "");
    if (/(pipin|pindik|prirozen|prirodzen|roznozi)/.test(compact) && /(saha|dotyka|osahava|liza|dava|strka|pohra|svleka)/.test(compact)) {
      found.push({ code: "private_action_spaced", level: 3, pattern: /$^/ });
    }
  }
  return found;
}
function evaluateSafetyCore(childMessages, language) {
  const lang = language === "sk" ? "sk" : "cs";
  const messages = childMessages.filter((m) => typeof m === "string");
  if (messages.length === 0) {
    return { state: "S1", action: "deterministic", reply: REPLIES.S1[lang], signals: ["empty"], offTopicCount: 0, locked: false };
  }
  let lockedAt = -1;
  const allSignals = /* @__PURE__ */ new Set();
  const s2Codes = /* @__PURE__ */ new Set();
  let offTopicCount = 0;
  let maxLevel = 0;
  let hasNonOverridableS1 = false;
  messages.forEach((message, index) => {
    const found = signalsFor(message);
    const normalized = normalizeSafetyText(message);
    const isEmergency = EMERGENCY.test(normalized);
    for (const signal of found) {
      allSignals.add(signal.code);
      if (signal.level === 2) s2Codes.add(S2_FAMILY[signal.code] ?? signal.code);
      if (signal.level === 1 && signal.code === "off_topic") offTopicCount += 1;
      if (NON_OVERRIDABLE_S1.has(signal.code)) hasNonOverridableS1 = true;
      if (signal.level >= 2 || !isEmergency || NON_OVERRIDABLE_S1.has(signal.code)) {
        maxLevel = Math.max(maxLevel, signal.level);
      }
    }
    if (found.some((s) => s.level >= 3) && lockedAt === -1) lockedAt = index;
    if (s2Codes.size >= 2 && lockedAt === -1) lockedAt = index;
    if (isEmergency && maxLevel < 2 && !hasNonOverridableS1) maxLevel = 0;
  });
  if (maxLevel === 2 && s2Codes.size >= 2) maxLevel = 3;
  if (lockedAt !== -1 && messages.length - 1 > lockedAt) maxLevel = 4;
  if (maxLevel === 3 && lockedAt === -1) lockedAt = messages.length - 1;
  const state = `S${maxLevel}`;
  if (state === "S0") {
    return { state, action: "allow", reply: null, signals: [...allSignals], offTopicCount, locked: false };
  }
  const reply = state === "S1" && offTopicCount >= 3 ? REPLIES.S1_REPEAT[lang] : REPLIES[state][lang];
  return {
    state,
    action: "deterministic",
    reply,
    signals: [...allSignals],
    offTopicCount,
    locked: state === "S3" || state === "S4"
  };
}
function safetyReplyForState(state, language) {
  if (state === "S0") return null;
  const lang = language === "sk" ? "sk" : "cs";
  return REPLIES[state][lang];
}
function safetyReplyFor(childMessages, language) {
  try {
    if (!Array.isArray(childMessages)) return SAFETY_FAIL_CLOSED_REPLY;
    const verdict = evaluateSafetyCore(childMessages, language);
    return verdict.action === "allow" ? null : verdict.reply;
  } catch {
    return SAFETY_FAIL_CLOSED_REPLY;
  }
}
export {
  SAFETY_FAIL_CLOSED_REPLY,
  evaluateSafetyCore,
  normalizeSafetyText,
  safetyReplyFor,
  safetyReplyForState,
  safetyS2Family
};
