# Decisión de licencia y modelo comercial (issue #133)

> ⚠️ **Información general, no asesoría legal.** Este documento registra el estado y la decisión pendiente del proyecto; no sustituye consejo de un abogado especializado en licencias de software. Fecha de registro: 2026-12-11.

## Estado actual

- El proyecto se distribuye bajo **AGPL-3.0-only** (`LICENSE`, `package.json`, insignia en `README.md`).
- La cláusula de uso en red de la AGPL implica que, si se ofrece una versión modificada como servicio a terceros (p. ej., SaaS a talleres), debe ofrecerse el código fuente correspondiente bajo AGPL-3.0 a los usuarios de ese servicio.
- **Modelo comercial: DECIDIDO (2026-12-12).** AGPL abierto tal cual: todo el proyecto se distribuye bajo AGPL-3.0-only, sin componentes cerrados ni CLA por ahora. Ver la sección "Decisión" al final de este documento.

## Decisión requerida antes de…

…monetizar, aceptar contribuciones externas con ánimo comercial, lanzar el auto-registro público (#86), el portal público de clientes o un add-on de facturación electrónica (FEL) cerrado:

- [ ] Elegir modelo: (a) AGPL abierto tal cual, (b) open-core (núcleo AGPL + componentes comerciales separados, no incluidos en este repo), o (c) excepción/licencia comercial dual.
- [ ] Si hay componentes cerrados: listar explícitamente cuáles viven **fuera** de este repositorio y el mecanismo que los separa (plugins/add-ons no incluidos, contratos, etc.).
- [ ] Si se quiere relicenciar en el futuro: introducir un CLA **antes** de aceptar contribuciones externas sustanciales; sin CLA ni cesión, relicenciar el conjunto exige consentimiento de todos los autores.
- [ ] Anotar la decisión y su fecha en este archivo y enlazarla desde `README.md`.

## Inventario de licencias transitivas (resumen)

Generado 2026-12-11 leyendo el campo `license` de cada `package.json` en `node_modules/` (~1015 paquetes instalados; lista completa reproducible con ese mismo script). Recuento por licencia:

| Licencia | Paquetes |
|---|---|
| MIT | 737 |
| Apache-2.0 | 57 |
| ISC | 53 |
| BSD-2-Clause | 14 |
| BSD-3-Clause | 13 |
| MIT-0 | 5 |
| BlueOak-1.0.0 | 5 |
| MPL-2.0 | 4 |
| CC0-1.0 / Unlicense | 2 / 2 |
| Resto (expresiones compuestas, CC-BY-4.0, EPL-2.0, PSF-2.0, 0BSD, FSL-1.1-Apache-2.0, WTFPL…) | 1–2 c/u |

Paquetes con componentes **copyleft** detectados (revisar antes de cualquier distribución cerrada):

- `ua-parser-js` — AGPL-3.0-or-later
- `jszip` — (MIT OR GPL-3.0-or-later)
- `@img/sharp-wasm32` — Apache-2.0 AND LGPL-3.0-or-later AND MIT
- `@img/sharp-win32-x64` — Apache-2.0 AND LGPL-3.0-or-later

El grueso del árbol es permisivo (MIT/Apache/BSD). Atención: `ua-parser-js` bajo AGPL-3.0-or-later merece revisión específica si alguna vez se distribuye una versión que lo incorpore de forma que no sea "mera agregación"; no es asesoría legal, es una alerta para la revisión del abogado.

## Decisión registrada (2026-12-12)

- **Modelo elegido: (a) AGPL abierto tal cual.** Todo el proyecto se mantiene bajo AGPL-3.0-only; no habrá componentes cerrados en el repo ni add-ons propietarios por ahora.
- Si en el futuro se abre un modelo open-core o dual, hará falta un CLA **antes** de aceptar contribuciones externas sustanciales (ver checklist arriba).
- Inventario de licencias transitivas: ver la sección siguiente. Los paquetes copyleft detectados (ua-parser-js AGPL, jszip GPL dual) ya conviven con la licencia AGPL del proyecto.
- Esta decisión se registra a petición del titular del proyecto (issue #133) y se puede revisar más adelante.