# Krzysztof Gołacki: strona osobista

Wersja do oceny. Strona statyczna (React, Vite, Tailwind), generowana do HTML przy budowaniu.

Podgląd: https://doktorfarm.github.io/golacki-cv/

## Uruchomienie

```bash
npm install
npm run dev       # podgląd na żywo
npm run build     # produkcyjna wersja w dist/
```

## Gdzie co jest

- `src/data.js`: wszystkie teksty, projekty, doświadczenie, FAQ
- `src/components/`: sekcje strony; `Hero.jsx` to scena WebGL „chaos → serce → rytm” (`src/lib/heartScene.js`, model serca `src/assets/heart.bin`), `ContactOrb.jsx` to kula kontaktu
- `scripts/images.mjs`: zrzuty z `media/` do AVIF/WebP

Wersja publikowana tutaj jest ukryta przed wyszukiwarkami. Zawiera aktualne CV do pobrania (`public/assets/Krzysztof-Golacki-CV.pdf`, z numerem telefonu i adresem e-mail).
