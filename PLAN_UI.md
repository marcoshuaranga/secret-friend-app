# PLAN_UI — Cobertura automática de la interfaz

Complementa a [`PLAN.md`](./PLAN.md). El **qué** está en [`PRD.md`](./PRD.md) (§6 y RF-7, RF-15); aquí vive qué falta probar automáticamente en la UI. Fuera del alcance de las fases 0 a 7: es un objetivo aparte.

## Estado actual

- Los escenarios de `apps/e2e` corren solo en un teléfono simulado (Pixel 7) y en modo claro.
- Cubiertos: movimiento reducido (sin giro largo ni confeti), botón "Girar" como alternativa al swipe, flujo completo de crear, elegir, girar y revisitar.
- Revisado solo a mano (PLAN.md, fase 7): modo oscuro, accesibilidad y rendimiento con capturas.

## Qué falta cubrir

| Tema | Requisito | Qué comprobar |
|---|---|---|
| Anchos de pantalla | PRD §6: 360–430 px primero, usable en escritorio | Páginas `/`, `/nuevo`, `/e`, `/admin` a 360, 430 y 1280 px: sin scroll horizontal, controles visibles y pulsables |
| Modo oscuro | PLAN.md: estilo neutro con modo oscuro | Las mismas páginas con `prefers-color-scheme: dark`: sin texto ilegible ni controles invisibles |
| Contraste y etiquetas | PRD §6 (accesibilidad) | `axe-core` sobre cada página y estado (lista, confirmación, ruleta, resultado, panel): cero violaciones graves |
| Foco y teclado | PRD §6, RF-7 | Recorrer con Tab el flujo de elegir nombre y girar con Enter; foco siempre visible; diálogos devuelven el foco |
| Resultado anunciado | PLAN.md, fase 7 | El resultado y el nombre de la ruleta están en regiones `aria-live` |
| Controles pulsables | Bugs ya vistos: adorno que tapaba el botón de sonido; botón con `data-disabled` | Comprobar que ningún elemento decorativo intercepta clics y que los botones habilitados reciben eventos de puntero |

## Propuesta técnica

- Feature `apps/e2e/features/ui_accessibility.feature` con las etiquetas `@a11y @ui`; los escenarios de anchos y modo oscuro usan un contorno de escenario (*Scenario Outline*) con ejemplos de ancho y de esquema de color.
- Los pasos reutilizan el ejecutor y el mundo de `apps/e2e/support`; solo se añade la opción de tamaño y esquema de color al crear el teléfono simulado.
- `axe-core` como dependencia de desarrollo de `apps/e2e` (respetando la política de antigüedad de pnpm 12).
- No hay capturas de pantalla como criterio de aprobación: no son estables entre equipos. Si se quieren, se guardan como artefacto del CI sin comparar.

## Criterios de aceptación

- `pnpm test:e2e` incluye los escenarios `@a11y` y pasa en CI.
- Ninguna violación grave o crítica de `axe-core` en las cuatro páginas.
- Ningún escenario existente se debilita para hacerlos pasar.

## Fuera de alcance

Comparación visual de píxeles, pruebas en navegadores distintos de Chromium y pruebas de rendimiento (ya medidas en PLAN.md, fase 7).
