# Studio Geometra Giannetta

Landing page dello studio, con una casa veneta in 3D che cambia mentre si scorre: rilievo, catasto, sanatoria, titoli edilizi, energia.

HTML, CSS e JavaScript senza framework. Il 3D è fatto con three.js.

```
npm ci
npm run build
```

Poi servire la cartella con un server statico qualsiasi (non aprire `index.html` con doppio clic). A ogni push su `main` il sito viene pubblicato su GitHub Pages.

- `index.html`, `privacy.html`, `404.html`, `style.css`: pagine e stile
- `src/casa.js`: la casa, il terreno e gli strumenti
- `src/stage.js`: camera, luci e passaggi tra le viste
- `src/main.js`: scroll, schede e modulo
- `src/dito.js`: scroll su telefono, senza inerzia

Il modulo non ha un server: prepara un messaggio email o WhatsApp che parte solo quando lo invia il visitatore.

Quando il sito passerà sul dominio definitivo va aggiornato `og:image` in `index.html`.
