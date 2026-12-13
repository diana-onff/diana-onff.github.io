/* ---------- What's new: the release overview ----------
 *
 * Opened from Settings ("Wat is er nieuw"), nowhere else: no message after an
 * update, on purpose. Newest version first, a few short lines per version in
 * plain language, and one block for everything before 1.21.0 (the repository's
 * history only goes back to 1.20.0, so the early versions are summed up rather
 * than listed one by one).
 *
 * Written in Dutch and English; every other language shows the English text,
 * so a new version only ever needs these two. The screen's own labels (title,
 * back button) do follow all eight languages.
 *
 * Adding a version: put a new entry at the TOP of RELEASES, with the same
 * number as APP_VERSION in core.js. test_releases.py checks that the newest
 * entry here is the version the app reports.
 */
const RELEASES = [
  { v: '2.2.16', date: '2026-12-12',
    nl: ['Beveiliging: gegevens uit de WWFF-lijst (laatste activatie, landnamen) worden nu overal als gewone tekst getoond, nooit als code.',
         'Het Beheerscherm opent niet meer binnen een embed of een iframe van een andere website.'],
    en: ['Security: data from the WWFF list (last activation, country names) is now always shown as plain text, never read as code.',
         'The Admin screen no longer opens inside an embed or inside another website\'s iframe.'] },

  { v: '2.2.15', date: '2026-11-29',
    nl: ['Veldinfo > Condities toont nu twee meters naast elkaar: links de zonneactiviteit (SFI), rechts de geomagnetische activiteit (Kp). Onder de SFI staan de zonnevlekken, onder de Kp de A-index.',
         'Beide meters gebruiken dezelfde kleuren met dezelfde betekenis: groen is goed voor verbindingen, amber matig, donkerrood slecht. Bij de SFI is hoog dus groen (onder 90 rood, vanaf 130 groen), bij de Kp is hoog rood.'],
    en: ['Field info > Conditions now shows two dials side by side: solar activity (SFI) on the left, geomagnetic activity (Kp) on the right. Sunspots are shown under the SFI, the A index under the Kp.',
         'Both dials use the same colours with the same meaning: green is good for contacts, amber fair, dark red poor. On the SFI dial high is green (red below 90, green from 130), on the Kp dial high is red.'] },

  { v: '2.2.14', date: '2026-11-22',
    nl: ['Diana ingesloten op een andere website (zoals de kaart op wwff.co) heeft nu bovenaan een keuzelijst met de landen waarvan Diana de grenzen kent. Kies je een land, dan laadt Diana die grenzen en gaat de kaart erheen.',
         'Met ?prog= in het adres bepaal je met welk land Diana opent, bijvoorbeeld ?embed=1&prog=DLFF voor Duitsland. Die keuze geldt alleen voor dat bezoek en verandert je eigen instellingen niet.'],
    en: ['Diana embedded on another website (such as the map on wwff.co) now has a picker at the top with the countries Diana has boundaries for. Pick a country and Diana loads its boundaries and moves the map there.',
         'With ?prog= in the address you choose the country Diana opens with, for example ?embed=1&prog=DLFF for Germany. That choice holds for that visit only and does not change your own settings.'] },

  { v: '2.2.13', date: '2026-11-14',
    nl: ['Nieuw in Instellingen: de knop Handleiding. Die opent de handleiding van Diana in je browser, in je eigen taal. Diana zelf blijft gewoon staan waar je was.'],
    en: ['New in Settings: the User guide button. It opens the Diana user guide in your browser, in your own language. Diana itself stays exactly where you were.'] },

  { v: '2.2.12', date: '2026-11-14',
    nl: ['Het vak over geblokkeerde scripts op het startscherm verschijnt nu na 20 seconden in plaats van 10. Op een heel zwakke verbinding kon het bij een eerste bezoek anders onterecht even opduiken.',
         'Blokkeert een scriptblocker alleen de kaartbibliotheek, dan merkt Diana dat zelf: het vak verschijnt meteen en het startscherm blijft staan.'],
    en: ['The box about blocked scripts on the start screen now appears after 20 seconds instead of 10. On a very weak connection it could otherwise show briefly for nothing on a first visit.',
         'If a script blocker stops only the map library, Diana notices it herself: the box shows at once and the start screen stays.'] },

  { v: '2.2.11', date: '2026-11-14',
    nl: ['Blijft Diana op het startscherm hangen omdat een scriptblocker alle scripts tegenhoudt, dan verschijnt na 10 seconden een vak dat uitlegt wat er aan de hand is: sta scripts toe voor diana-onff.github.io en herlaad de pagina met F5 of Ctrl+R (Mac: Cmd+R). Dat vak werkt zelf zonder scripts.',
         'Nieuw document voor wie streng beveiligt: wat Diana laadt, van waar, en waarom (docs/SECURITY_USERS.md).'],
    en: ['If Diana stays on the start screen because a script blocker stops every script, a box appears after 10 seconds explaining what is going on: allow scripts for diana-onff.github.io and reload the page with F5 or Ctrl+R (Mac: Cmd+R). That box works without any script itself.',
         'New document for security-minded users: what Diana loads, from where, and why (docs/SECURITY_USERS.md).'] },

  { v: '2.2.10', date: '2026-11-13',
    nl: ['Gebieden die over elkaar liggen: een tik opent nu het kleinste gebied onder je vinger. Een reservaat binnen een groter natuurgebied was tot nu toe niet te kiezen, omdat het grote erbovenop lag.',
         'Het paneel toont de andere gebieden op dat punt als knoppen, zodat je met een tik wisselt. Sta je met je gps in meerdere gebieden tegelijk, dan opent het kleinste en staan de andere erbij.',
         'Velden naast elkaar staan nu altijd op één lijn, ook als een label in een langere taal over twee regels loopt. Het label voor het roepteken van de activator is in elke taal één kort woord, bijvoorbeeld "Ativador" in het Portugees.'],
    en: ['Areas that lie on top of each other: a tap now opens the smallest area under your finger. A reserve inside a larger nature area could not be selected until now, because the larger one lay on top.',
         'The panel shows the other areas at that point as buttons, so you switch with a tap. If your GPS puts you in several areas at once, the smallest opens and the others are listed with it.',
         'Fields side by side now always stay in line, also when a label runs over two lines in a longer language. The label for the activator\'s callsign is one short word in every language, for example "Ativador" in Portuguese.'] },

  { v: '2.2.9', date: '2026-11-09',
    nl: ['Beheer: een .kml-bestand wordt bij het uploaden zelf omgezet naar .kmz. De omzetting op GitHub leest alleen .kmz en sloeg een .kml stil over. Lukt die omzetting op een toestel niet, dan meldt Diana dat en vraagt ze om een .kmz. Een ander bestandstype krijgt meteen een foutmelding en wordt niet verstuurd.',
         'Beheer: sluit je de app terwijl een upload wordt omgezet, dan pikt Diana hem bij het volgende openen weer op en toont ze dat de omzetting loopt. Een eerdere pull request zat dat soms in de weg, waardoor de opvolging verdween.',
         'Beheer: "Nu live" toont nu alle landen met hun bronbestand en release, niet alleen het laatst verwerkte.'],
    en: ['Admin: a .kml file is turned into a .kmz while uploading. The conversion on GitHub only reads .kmz and silently skipped a .kml. If that conversion does not work on a device, Diana says so and asks for a .kmz. Any other file type gets an error straight away and is not sent.',
         'Admin: if you close the app while an upload is being converted, Diana picks it up again the next time and shows that the conversion is running. An earlier pull request sometimes got in the way, and the follow-up disappeared.',
         'Admin: "Live now" lists every country with its source file and release, not only the one converted last.'] },

  { v: '2.2.8', date: '2026-11-08',
    nl: ['Het welkomstscherm zegt nu ook wat je locatie oplevert (de kaart toont automatisch het gebied waar je staat en de referenties in je buurt) en dat Diana ook zonder werkt: je geeft dan je locator in bij Instellingen.'],
    en: ['The welcome screen now also says what your location gives you (the map automatically shows the area you are in and the references near you) and that Diana works without it too: you then enter your locator under Settings.'] },

  { v: '2.2.7', date: '2026-11-08',
    nl: ['Op het welkomstscherm staat nu ook dat de toestemming voor je locatie niet geldt voor andere programma\'s, naast niet voor andere websites.'],
    en: ['The welcome screen now also says that the location permission does not apply to other programs, besides not to other websites.'] },

  { v: '2.2.6', date: '2026-11-08',
    nl: ['Het welkomstscherm zegt nu duidelijk dat de toestemming voor je locatie alleen voor Diana geldt, niet voor andere websites, en dat Diana je positie alleen vraagt terwijl je de app gebruikt.'],
    en: ['The welcome screen now says clearly that the location permission is for Diana only, not for other websites, and that Diana only asks for your position while you are using the app.'] },

  { v: '2.2.5', date: '2026-11-05',
    nl: ['Veldinfo → Gebieden toont nu ook voor referenties buiten je eigen land de datum van de laatste activatie, en sorteren op "Laatst actief" werkt daar nu ook. Het paneel van een blauw bolletje toont die datum ook.',
         'De datums komen uit de WWFF-directory en worden elke nacht ververst. Diana haalt alleen de programma\'s op die in jouw buurt liggen.'],
    en: ['Field info → Areas now shows the date of the last activation for references outside your own country too, and sorting on "Last active" works for them as well. The panel of a blue dot shows that date too.',
         'The dates come from the WWFF directory and are refreshed every night. Diana only fetches the programmes that are near you.'] },

  { v: '2.2.4', date: '2026-11-04',
    nl: ['De blauwe bolletjes staan meteen op de kaart zodra de wereldwijde lijst binnen is. Ze wachtten tot nu op de lettertypes voor de getallen, en bij een trage of onderbroken verbinding bleven ze daardoor weg. Hetzelfde voor spots en punten zonder grens.',
         'De knoppen "land" en "Wereldwijd" tonen bij het opstarten meteen je bewaarde keuze. Ze stonden de eerste seconden op ONFF, ook als je Wereldwijd gekozen had.',
         'Een tik op een groepje blauwe bolletjes zoomt weer in.'],
    en: ['The blue dots are on the map as soon as the worldwide list is in. Until now they waited for the fonts of the numbers, so on a slow or broken connection they stayed away. The same for spots and points without a boundary.',
         'The country and Worldwide buttons show your saved choice right from the start. For the first seconds they showed ONFF, even when you had chosen Worldwide.',
         'Tapping a group of blue dots zooms in again.'] },

  { v: '2.2.3', date: '2026-11-03',
    nl: ['Zoeken op de kaart vindt nu elke WWFF-referentie, ook in een land waarvan Diana geen grenzen heeft. Typ je alleen een nummer, dan zoekt Diana in je eigen land.',
         'Veldinfo → Gebieden toont nu ook referenties van andere landen in de buurt, bijvoorbeeld over de grens. Bij een land zonder grenzen in Diana (zoals Spanje) bleef die lijst leeg en meldde Diana ten onrechte dat je positie niet gekend was.',
         'Voor referenties uit een ander land kent Diana het aantal QSO\'s, maar niet de datum van de laatste activatie. Een tik opent het paneel, met Meld jezelf actief en Activatie aankondigen.'],
    en: ['Search on the map now finds every WWFF reference, also in a country Diana has no boundaries for. Type just a number and Diana looks in your own country.',
         'Field info → Areas now also lists references from other countries nearby, across the border for instance. For a country without boundaries in Diana (such as Spain) that list stayed empty and Diana wrongly said it did not know your position.',
         'For references from another country Diana knows the QSO count but not the date of the last activation. A tap opens the panel, with Spot yourself here and Announce an activation.'] },

  { v: '2.2.2', date: '2026-11-01',
    nl: ['Alleen voor het Diana-team: een onthouden toegangstoken in het beheerscherm wordt nu versleuteld bewaard met een wachtzin van minstens 10 tekens. Bij het openen vraagt Diana die wachtzin. Een token dat nog onversleuteld op het toestel stond, is meteen gewist.',
         'De insluitcode in het beheerscherm verbergt de spots nu echt als je het vinkje uitzet.'],
    en: ['For the Diana team only: a remembered access token in the admin screen is now stored encrypted with a passphrase of at least 10 characters. Diana asks for that passphrase when you open it. A token that was still stored unencrypted on the device has been deleted right away.',
         'The embed code in the admin screen now really hides the spots when you untick the box.'] },

  { v: '2.2.1', date: '2026-11-01',
    nl: ['Beveiliging aangescherpt vóór de brede release. Namen en gegevens uit de gebiedsbestanden worden altijd als gewone tekst getoond, nooit als code. Voor jou verandert er niets zichtbaars.'],
    en: ['Security tightened ahead of the wider release. Names and details from the area files are always shown as plain text, never as code. Nothing changes in what you see.'] },

  { v: '2.2.0', date: '2026-10-29',
    nl: ['Elke referentie op de kaart is nu aantikbaar. Een blauw bolletje uit een ander land opent hetzelfde paneel als een gebied: locator, CQ- en ITU-zone, QSO\'s of ATNO, afstand en richting vanaf jou, en de website als die gekend is. Alleen wat Diana echt weet, dus geen lege vakjes.',
         'Onder elk paneel staan nu twee knoppen: "Meld jezelf actief" en nieuw "Activatie aankondigen". Beide vullen de referentie al voor je in, ook bij een referentie zonder grens.',
         'Heeft Diana de grenzen van dat land, dan kan je het met één tik in detail tonen. Dat is hetzelfde als het land kiezen in Instellingen.'],
    en: ['Every reference on the map can now be tapped. A blue dot from another country opens the same panel as an area: locator, CQ and ITU zone, QSOs or ATNO, distance and bearing from you, and the website when it is known. Only what Diana really knows, so no empty boxes.',
         'Every panel now has two buttons: "Spot yourself here" and the new "Announce an activation". Both fill in the reference for you, also for a reference without a boundary.',
         'When Diana has the boundaries for that country, one tap shows it in detail. That is the same as picking the country in Settings.'] },

  { v: '2.1.0', date: '2026-10-16',
    nl: ['Nieuw: een opstartwizard. Bij de allereerste start stelt Diana na het welkomstscherm een paar korte vragen: taal, je roepnamen en locator, je land, je snelknoppen en de bandenlijst. Alles wordt meteen bewaard in Instellingen.',
         'Daarna volgt, als je wil, een korte rondleiding langs de schermen, met uitleg over wat je ziet.',
         'Al langer gebruiker? Je kan de wizard zelf starten via Instellingen, "Opstartwizard opnieuw doorlopen". Hij begint dan van je huidige instellingen.'],
    en: ['New: a setup wizard. On the very first start, right after the welcome screen, Diana asks a few short questions: language, your callsigns and locator, your country, your quick buttons and the band list. Everything is saved straight into Settings.',
         'After that, if you like, a short tour of the screens explains what you are looking at.',
         'Been using Diana for a while? Start the wizard yourself from Settings, "Run the setup wizard again". It starts from your current settings.'] },

  { v: '2.0.0', date: '2026-10-04',
    nl: ['Diana 2.0: een opgeruimde versie, met minder knoppen die je niet nodig hebt.',
         'De knop "Dit gebied offline bewaren" is weg. Kaartstukken die je al bekeken hebt, blijven wel nog een tijd bewaard op je toestel.',
         'De instelling om jezelf altijd op de oude manier te spotten is weg: je meldt jezelf via Meld. Lukt het versturen daar niet, dan biedt Diana zelf nog altijd de oude manier aan als uitweg.',
         'De grijze schakelaar "BCA, BLHA…" in het lagenmenu is weg.'],
    en: ['Diana 2.0: a tidied-up version, with fewer buttons you do not need.',
         'The "Save this area offline" button has been removed. Map tiles you have already viewed are still kept on your device for a while.',
         'The setting to always spot yourself the old way has been removed: you spot yourself through Spot. If sending fails there, Diana still offers the old way as a way out.',
         'The grey "BCA, BLHA…" switch in the layers menu has been removed.'] },

  { v: '1.30.1', date: '2026-10-04',
    nl: ['Condities: een lichte geomagnetische storm (Kp 5 en 6) maakt nu enkel 20, 15 en 10 m slechter. Voor NVIS en Europa op 80 en 40 m telt pas een zware storm (Kp 7 of meer).',
         'Onder de Kp-wijzer staat dat Kp een wereldwijde waarde is, geen meting op jouw positie.'],
    en: ['Conditions: a minor geomagnetic storm (Kp 5 and 6) now only lowers 20, 15 and 10 m. For NVIS and Europe on 80 and 40 m, only a strong storm (Kp 7 or more) counts.',
         'Under the Kp dial it now says that Kp is a worldwide value, not a measurement at your position.'] },

  { v: '1.30.0', date: '2026-10-04',
    nl: ['Het tabblad Sessie is weg.',
         'Regels heeft twee tabbladen: Regels en Bandplan. Regels toont een selectie uit de officiële WWFF-regels, ook geldig voor ONFF, in alle talen, met een voorbeeld van de juiste naam voor je logbestand.',
         'Veldinfo opent altijd op Gebieden en Regels altijd op Regels.',
         'Condities toont wanneer de cijfers echt opgehaald zijn (bijvoorbeeld "Bijgewerkt om 10:33 (2 u geleden)"). GitHub haalt ze om de paar uur op; de waarschuwing komt pas na 8 uur.',
         'Onderhoud: de GitHub-taken gebruiken de nieuwe versies van hun bouwstenen, zodat ze blijven werken, en de nachtelijke gegevensupdate start op een rustiger moment (02:17 UTC).'],
    en: ['The Session tab has been removed.',
         'Rules has two tabs: Rules and Band plan. Rules shows a selection from the official WWFF rules, also valid for ONFF, in every language, with an example of the right name for your log file.',
         'Field info always opens on Areas, and Rules always on Rules.',
         'Conditions shows when the numbers were really fetched (for example "Updated at 10:33 (2 h ago)"). GitHub fetches them every few hours; the warning only comes after 8 hours.',
         'Maintenance: the GitHub jobs use the new versions of their building blocks, so they keep working, and the nightly data update starts at a quieter moment (02:17 UTC).'] },

  { v: '1.29.2', date: '2026-10-02',
    nl: ['Bij een aankondiging blijven de velden Begin en Einde binnen het kader: naast elkaar als ze allebei passen, anders onder elkaar.'],
    en: ['When announcing an activation, the Start and End fields stay inside the card: side by side when both fit, otherwise one under the other.'] },

  { v: '1.29.1', date: '2026-10-02',
    nl: ['Condities toont nu de officiële Kp per 3 uur, zoals radioamateurs hem gewoonlijk noemen. De schatting per minuut staat er klein onder.',
         'De Kp-wijzer licht ook bij Kp 0 op, en de naald loopt niet meer over de cijfers.'],
    en: ['Conditions now shows the official Kp per 3 hours, as radio amateurs usually quote it. The estimate per minute is shown small underneath.',
         'The Kp dial also lights up at Kp 0, and the needle no longer runs over the numbers.'] },

  { v: '1.29.0', date: '2026-10-02',
    nl: ['"In de buurt" heet nu "Veldinfo", met drie tabbladen: Gebieden, Locatie (het vroegere Info) en het nieuwe Condities.',
         'Condities toont het ruimteweer van NOAA (Kp met een wijzer, SFI, A en zonnevlekken), per band een kleurenbalk van ochtend tot nacht in de kleuren van de Kp-wijzer, met wat "goed" betekent (NVIS, EU of DX) en wat nu geldt, als ruwe indicatie volgens SFI, Kp, seizoen en dagdeel, en zonsopgang en zonsondergang op jouw positie.',
         'De privacypagina spreekt over WWFF in het algemeen, niet enkel over ONFF, en de app heet voortaan "Diana Fauna & Flora".'],
    en: ['"Nearby" is now "Field info", with three tabs: Areas, Location (the former Info) and the new Conditions.',
         'Conditions shows the space weather from NOAA (Kp on a dial, SFI, A and sunspots), per band a colour bar from morning to night in the colours of the Kp dial, with what "good" means (NVIS, EU or DX) and what applies now, as a rough indication from SFI, Kp, season and part of the day, and sunrise and sunset at your position.',
         'The privacy page speaks of WWFF in general, not only ONFF, and the app is now called "Diana Fauna & Flora".'] },

  { v: '1.28.0', date: '2026-10-01',
    nl: ['De knop Kaart onderaan zet de kaart altijd op je eigen positie, ook na het bekijken van een spot of aankondiging. De zoom blijft zoals hij was.',
         'Zonder GPS-positie gaat de kaart naar het midden van je locator uit Instellingen, en de melding zegt dat.',
         'Is je positie onnauwkeuriger dan 30 m of ouder dan 2 minuten, dan zoekt de knop Kaart ook meteen een nieuwe GPS-positie.',
         'De tip over een onnauwkeurige positie leest vlotter.'],
    en: ['The Map button at the bottom always puts the map on your own position, also after looking at a spot or announcement. The zoom stays as it was.',
         'Without a GPS position the map goes to the middle of your locator from Settings, and the message says so.',
         'If your position is less accurate than 30 m or older than 2 minutes, the Map button also looks for a new GPS position right away.',
         'The tip about an inaccurate position reads more smoothly.'] },

  { v: '1.27.0', date: '2026-10-01',
    nl: ['Het kruisje bij een spot of aankondiging die je uit de lijst opende, sluit enkel het infovenster: je blijft op de ingezoomde kaart rond de spot.',
         'Terug naar de lijst gaat met de nieuwe knop "← Terug naar Spots" (of Agenda) bovenaan het infovenster, of met de terugknop van je telefoon, ook als het venster al dicht is.'],
    en: ['The x on a spot or announcement you opened from the list now only closes the info window: you stay on the zoomed-in map around the spot.',
         'Back to the list with the new "← Back to Spots" (or Agenda) button at the top of the info window, or with your phone\'s back button, even with the window already closed.'] },

  { v: '1.26.0', date: '2026-09-28',
    nl: ['Nieuw: dit overzicht, te openen vanuit Instellingen.',
         'De terugknop van je telefoon brengt je van een spot of aankondiging terug naar de lijst waar je vandaan kwam, en van dit overzicht terug naar Instellingen.',
         'Tekst die anderen bij een spot of aankondiging intypen, wordt altijd als gewone tekst getoond.',
         'Het detailscherm van een spot of aankondiging toont ook het aantal QSO\'s van het gebied, of ATNO.'],
    en: ['New: this overview, opened from Settings.',
         "Your phone's back button takes you from a spot or announcement back to the list you came from, and from this overview back to Settings.",
         'Text other people type into a spot or announcement is always shown as plain text.',
         'The detail sheet of a spot or announcement also shows the area\'s QSO count, or ATNO.'] },

  { v: '1.25.0', date: '2026-09-28',
    nl: ['Tik op een spot of aankondiging in de lijst: je ziet hem meteen ingezoomd op de kaart, met de details erbij. Sluiten brengt je terug naar de lijst.',
         'De knop Kaart toont nooit meer ongevraagd de plek van een spot.',
         'Lange detailschermen scrollen volledig, ook terug naar boven.',
         '"Meer info" met de website van het gebied staat nu ook in het gebiedspaneel.',
         'Gedownloade kaartgebieden en gebiedsgegevens blijven bewaard na een update, en de gegevens worden bij elke start ververst.'],
    en: ['Tap a spot or announcement in the list: it opens zoomed in on the map, with its details. Closing takes you back to the list.',
         'The Map button never shows a spot\'s location unasked any more.',
         'Long detail panels scroll all the way, back to the top too.',
         '"More info" with the area\'s website is now in the area panel as well.',
         'Downloaded map areas and area data survive an update, and the data is refreshed on every start.'] },

  { v: '1.24.0', date: '2026-09-28',
    nl: ['"Meer info" bij een spot: de website van het gebied uit de WWFF-lijst. Opent in je browser, Diana blijft open.',
         'Je kan nu op een aankondiging in de agenda tikken: band, mode, gebied en locator.',
         'Enkele QSO-tellingen die verkeerd werden ingelezen, kloppen weer (onder meer ONFF-0103 Scheps).'],
    en: ['"More info" on a spot: the area\'s website from the WWFF directory. Opens in your browser, Diana stays open.',
         'You can now tap an announcement in the agenda: band, mode, area and locator.',
         'A few QSO counts that were read wrongly are right again (among them ONFF-0103 Scheps).'] },

  { v: '1.23.0', date: '2026-09-25',
    nl: ['Bij elke spot en aankondiging het aantal QSO\'s van dat gebied, of ATNO als het nog nooit geactiveerd werd.',
         'Gebieden die de WWFF-lijst op een verkeerde plek zet, staan op de wereldkaart binnen hun eigen grens.',
         'De CQ- en ITU-zone in het gebiedspaneel staan nu even groot als de rest.'],
    en: ['Every spot and announcement shows the area\'s QSO count, or ATNO if it has never been activated.',
         'Areas the WWFF directory puts in the wrong place appear inside their own boundary on the world map.',
         'The CQ and ITU zone in the area panel are now the same size as everything else.'] },

  { v: '1.22.0', date: '2026-09-24',
    nl: ['In de buurt > Info: tijd, locator, positie, CQ- en ITU-zone, ITU-regio en de drie dichtste WWFF-gebieden.',
         'Het gebiedspaneel toont de locator en de CQ/ITU-zone.',
         'Aangekondigde activaties uit andere landen verschijnen ook op de kaart.',
         'Gebieden die bij het inlezen een verkeerd nummer kregen, staan weer juist (bijvoorbeeld ONFF-0253 en 0254).'],
    en: ['Nearby > Info: time, locator, position, CQ and ITU zone, ITU region and the three nearest WWFF areas.',
         'The area panel shows the locator and the CQ/ITU zone.',
         'Announced activations in other countries appear on the map too.',
         'Areas that got a wrong number when read in are right again (for example ONFF-0253 and 0254).'] },

  { v: '1.21.1', date: '2026-09-24',
    nl: ['Een knop om precieze locatie toe te staan, met uitleg per toestel.'],
    en: ['A button to allow precise location, with instructions per device.'] },

  { v: '1.21.0', date: '2026-09-24',
    nl: ['Welkomstscherm bij de eerste start, met de vraag naar je locatie en naar statistieken.',
         'Privacypagina onder Instellingen, en alles op dit toestel in één keer wissen.'],
    en: ['A welcome screen on first start, asking about your location and about statistics.',
         'A privacy page under Settings, and wiping everything on this device in one go.'] },

  { v: '', date: '', earlier: true,
    nl: ['Kaart met de grenzen van de natuurgebieden, zoeken op naam of nummer, en met je GPS: sta ik binnen dit gebied?',
         'Live WWFF-spots en de agenda, wereldwijd of per land, met richting en afstand.',
         'Zelf spotten en een activatie aankondigen via WWFF Spotline.',
         'Meerdere landen met grenzen, de andere landen als punten.',
         'Sessie met GPX-spoor als bewijs, het scherm "In de buurt", het bandplan, en acht talen.',
         'Werkt offline met de laatst opgehaalde gegevens en een vooraf gedownload kaartgebied, en is te installeren als app.'],
    en: ['A map with the boundaries of the nature areas, search by name or number, and with your GPS: am I inside this area?',
         'Live WWFF spots and the agenda, worldwide or per country, with bearing and distance.',
         'Spot yourself and announce an activation through WWFF Spotline.',
         'Several countries with boundaries, the others as points.',
         'Sessions with a GPX track as proof, the Nearby screen, the band plan, and eight languages.',
         'Works offline with the last data it fetched and a map area downloaded beforehand, and can be installed as an app.'] },
];

function renderReleases(){
  const box = $('relList'); if(!box) return;
  const text = r => (lang === 'nl' ? r.nl : r.en) || r.en || [];
  const when = d => {
    const dt = new Date(d + 'T12:00:00');
    return isNaN(dt) ? '' : dt.toLocaleDateString(locale(), {day:'numeric', month:'long', year:'numeric'});
  };
  box.innerHTML = RELEASES.map(r => `
    <div class="card rel${r.v === APP_VERSION ? ' current' : ''}">
      <div class="relhead">
        <b>${r.earlier ? escH(t('rel.earlier')) : escH(r.v)}</b>
        ${r.v === APP_VERSION ? `<span class="pill">${escH(t('rel.current'))}</span>` : ''}
        <span class="reldate">${r.earlier ? '' : escH(when(r.date))}</span>
      </div>
      <ul>${text(r).map(li => `<li>${escH(li)}</li>`).join('')}</ul>
    </div>`).join('');
}

/* Like the privacy page: not a screen in the bottom bar, opened from Settings,
   and back always leads to Settings (the phone's back button too, see
   pushBack() in nav.js). */
function openReleases(){
  document.querySelectorAll('.view').forEach(v => v.classList.remove('on'));
  [...$('nav').children].forEach(c => c.classList.remove('on'));
  renderReleases();
  const view = $('viewReleases');
  view.classList.add('on');
  view.scrollTop = 0;
  pushBack(closeReleases);
}
function closeReleases(){
  if(!$('viewReleases').classList.contains('on')) return;
  document.querySelector('#nav button[data-view="viewSet"]').click();
}
$('relOpenBtn').onclick = openReleases;
$('relBack').onclick = closeReleases;
$('relBackTop').onclick = closeReleases;
