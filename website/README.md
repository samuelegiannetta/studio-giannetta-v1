# Sito Studio Geometra Giannetta (locale)

Sito vetrina con scena 3D scritta nel codice (three.js), scroll fluido (lenis) e animazioni (gsap). Nessun file 3D o video esterno.

## Avvio

```
cd website
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # cartella dist, solo per quando si deciderà di pubblicare
```

## Dove si cambia cosa

- Testi e sezioni: `index.html`
- Colori, font, spaziature: `src/style.css` (variabili in cima)
- Le cinque tappe della camera: `src/beats.js`
- La scena (terreno, pianta, casa, scala A-G): `src/world.js`
- Foto dei cantieri: `public/img/lavori/` (ridimensionate da `Lavori/`, originali intatti)
- `inspect.html` (solo sviluppo): le cinque inquadrature su un solo schermo

## Il modulo di contatto

Non c'è un server. Il pulsante apre il programma di posta del visitatore con un messaggio già scritto, indirizzato a info@studiogiannetta.com. Il messaggio arriva solo se il visitatore lo invia dal suo programma di posta.

## Da completare

- Informativa privacy: il sito attuale ha una pagina, qui non c'è ancora un link.
- Partita IVA e orari: non forniti, omessi.
- Didascalie delle foto: dedotte dai nomi delle cartelle, da controllare.
- Pubblicazione: esclusa per ora.
