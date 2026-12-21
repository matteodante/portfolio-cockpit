# Misurazione del sito

Le pagine pubbliche descrivono l’offerta e permettono di contattare Matteo
anche senza statistiche attive. Il gioco parte dalla homepage. L’avvio, il
codice di accesso, la chat e il contenuto del CV restano fuori dagli eventi
di marketing.

## Pagine e acquisizione

| Servizio / prova | Italiano | Inglese |
| --- | --- | --- |
| Siti web | /it/servizi/sviluppo-siti-web | /en/services/web-development |
| App e software | /it/servizi/sviluppo-app-software | /en/services/app-software-development |
| Automazioni AI | /it/servizi/automazioni-ai | /en/services/ai-automation |
| PiùUDITO, un cliente e tre siti | /it/progetti/piuudito | /en/projects/piuudito |

Le card della homepage portano alle rispettive pagine. La pagina servizio
spiega l’offerta, mostra progetti reali, risponde a domande concrete e porta
a Cal.com. Siti web, app e AI hanno preventivo su richiesta, con prezzo
da concordare in base al progetto. Nessun pacchetto a prezzo fisso è confermato.

Per i percorsi canonici su `www.matteodante.it`, gli alternate, la sitemap
e i dati strutturati vedi [i metadati pubblici](technical-metadata.md).

## Eventi dopo il consenso

| Evento | Cosa significa | Cosa non dimostra |
| --- | --- | --- |
| page_view | Pagina pubblica vista dopo consenso | Lettura completa |
| service_opened | Clic su una pagina servizio | Richiesta ricevuta |
| case_study_opened | Clic sul caso PiùUDITO | Acquisto |
| project_opened | Clic su sito, App Store o repository | Uso del prodotto |
| booking_opened | Clic verso Cal.com o apertura popup | Prenotazione |
| booking_created | Callback bookingSuccessfulV2 del popup | Conferma, presenza, qualifica o vendita |
| contact_clicked | Clic sul link email | Email inviata o lead |

I link che presentano il portfolio e il cockpit usano `project_opened` con
`portfolio_website` o `portfolio_cockpit`. Il blog in inglese usa il percorso
dell’indice o del singolo articolo. I link diretti a Cal.com permettono di
misurare il clic. Solo il calendario incorporato può segnalare la creazione
della prenotazione tramite `bookingSuccessfulV2`.

## Configurazione e consenso

- Configurare in fase di build `NEXT_PUBLIC_GA_MEASUREMENT_ID` per GA4 e
  `NEXT_PUBLIC_POSTHOG_KEY` per PostHog. Sono indipendenti. Senza entrambi
  il pannello descrive solo le preferenze necessarie.
- `MarketingAnalytics` mostra la prima richiesta dopo 20 secondi. Il footer
  permette di riaprire subito le preferenze. La scelta vale 180 giorni in
  `localStorage`. Valori malformati, futuri o scaduti richiedono una nuova scelta.
- I tag si caricano solo su consenso esplicito. La revoca interrompe gli
  eventi, disabilita GA, elimina i cookie GA accessibili, disattiva PostHog
  e rimuove il suo identificativo locale. I consensi pubblicitari restano negati.
- `lib/analytics/client.ts` limita le proprietà applicative a etichette interne.
  GA riceve URL senza query e frammenti, percorsi ignoti come `/not-found` e
  il solo dominio di provenienza con protocollo. Le etichette UTM source,
  medium, campaign, content e id ammettono fino a 80 lettere ASCII, cifre,
  trattini o underscore. Non vengono memorizzate prima della scelta.
- PostHog invia gli eventi tramite il proxy `/ingest` verso la regione UE.
  Il proxy esclude i cookie del visitatore. `stripEventUrls` ripulisce gli URL.
  Autocapture, registrazioni, sondaggi e identificazione personale sono disattivati.

## Verifica

Eseguire `bun test lib/analytics` e controllare in un profilo pulito la
prima visita, il rifiuto, il consenso e la revoca. Verificare che un cambio
di lingua aggiorni il percorso e che entrare nel gioco non crei una pagina
separata. Simulare il callback del calendario senza creare appuntamenti reali.

## Piano sostenibile di contenuti

Prima osservare ricerche e contatti reali; poi scrivere una guida che
risponda a un dubbio frequente: cosa preparare per un sito, quando serve
un rifacimento, come definire una prima versione di app. Ogni guida deve
rimandare al servizio pertinente e includere esperienza o esempi reali.

Per il passaparola, condividere direttamente la pagina del servizio adatto.
Ogni mese controllare query e pagine in Search Console, visite con consenso,
aperture del calendario, prenotazioni e richieste effettivamente ricevute.
Tenere separati questi livelli. Con poco traffico, privilegiare qualità
delle richieste e conversazioni reali rispetto a test A/B senza campione.

## Fonti tecniche

- [Google: consenso](https://developers.google.com/tag-platform/security/guides/consent)
- [GA4: page view manuali](https://developers.google.com/analytics/devguides/collection/ga4/views)
- [Google: versioni localizzate](https://developers.google.com/search/docs/specialty/international/localized-versions)
- [Search Console](https://support.google.com/webmasters/answer/9128668?hl=it)
