# Dashboard: finanzas por voz

> Estado: **esqueleto funcionando** (25-12-2026). Pendiente: probarlo con el uso real.

## Problema

Apuntar gastos es tedioso: abrir una app, elegir categoría, teclear la cantidad… y al final se deja de hacer.
Quiero registrar un gasto **diciéndolo en voz alta**, en el ordenador o en el móvil, en un par de segundos.

## Usuario

Solo yo. **Fase 1: solo en el PC** (navegador en `localhost`). Fase 2: también desde el móvil (Android), con los mismos datos.

## Idea principal

1. Pulso el micrófono y digo: *«12,50 en el supermercado»*.
2. El texto se convierte en un registro: **cantidad** 12,50 €, **tipo** Supermercado, **fecha** hoy.
3. También por voz: *«borra el último gasto»*, *«cambia el supermercado de ayer a 15 euros»*.
4. Un **gráfico de tarta** muestra en qué tipos se ha ido el dinero del mes.

## MVP

- [x] Dictar un gasto (cantidad + tipo, fecha opcional: «ayer», «el lunes») y guardarlo.
- [x] Confirmación visible de lo entendido, con deshacer en un toque.
- [x] Modificar y borrar por voz (y también tocando la lista, por si la voz falla).
- [x] Varios gastos en una frase: «10 de gasolina y 5 de café» → dos registros.
- [x] Tipos con palabras clave: «súper», «Mercadona», «Lidl» → Supermercado.
- [x] Si no reconoce el tipo, **pregunta** (eliges de la lista) y **aprende** esa palabra para la próxima vez.
- [x] Gráfico de tarta del mes por tipo + total del mes; cambiar de mes.
- [x] Funciona en el PC (fase 1). Preparado para llevarlo al móvil sin rehacerlo (fase 2).

## Fuera de alcance (por ahora)

- Ingresos, presupuestos, ahorro y objetivos.
- Conexión con el banco o importar extractos.
- Varios usuarios o compartir gastos.
- Varias monedas.
- Acceso desde el móvil (fase 2).

## Datos

- Registro: `id, cantidad, tipo, concepto (texto dicho), fecha, creado`.
- Tipos iniciales: Supermercado, Restaurantes, Transporte, Gasolina, Hogar, Facturas, Ocio, Salud, Ropa, Suscripciones, Otros.
- Son datos personales: se guardan solo en mi PC. (Excepción: el audio pasa por el reconocimiento de voz del navegador.)

## Restricciones

- **Totalmente gratis**: sin APIs de pago.
- Debe entender bien español hablado: «doce con cincuenta», «12,50», «veinte pavos».

## Decisiones

| Tema | Propuesta | Por qué |
|---|---|---|
| Voz → texto | **Voice Flow** en el PC (local, pega el texto con Ctrl+V); micrófono del navegador (Web Speech) como alternativa en el móvil | Gratis y sin servidor. Móvil: Android, donde funciona bien. Nota: el navegador envía el audio a Google/Microsoft para reconocerlo. Alternativa 100 % local más adelante: Whisper. |
| Texto → registro | Intérprete propio por reglas (cantidades en español + palabras clave por tipo) | Gratis, instantáneo, predecible y sin IA. IA local (Ollama) solo como opción para frases raras. |
| App | Next.js + TypeScript + Tailwind, PWA | Mismo stack que The Carrot Book. |
| Gráfico | SVG propio (donut) | Sin dependencias; tarta interactiva sencilla. |
| Datos | SQLite local (libSQL) en el PC | Fase 1 solo PC. libSQL permite pasar a Turso o abrirlo al móvil en la fase 2 sin cambiar el código. |

## Preguntas resueltas

| Pregunta | Respuesta |
|---|---|
| Móvil | Android |
| Alojamiento | De momento solo en el PC |
| Tipo no reconocido | Preguntar y aprender la palabra |
| Varios gastos por frase | Sí |

| Guardar o confirmar | Guardar al momento, con «Deshacer» |
| Activar el micrófono en el PC | Voice Flow (doble Shift) |
| Editar los tipos | Sí, en «Tipos» (nombre, color, palabras clave) |

## Criterio de éxito

Durante un mes, apunto **todos** mis gastos por voz sin abrir ningún formulario, y el gráfico del mes refleja la realidad.
