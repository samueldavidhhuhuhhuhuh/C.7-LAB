# Explicacion
Middleware de caché LRU configurable para Express. Almacena respuestas de API en memoria y las sirve directamente en solicitudes repetidas, reduciendo llamadas innecesarias a la base de datos.

## Instalacion

Coloca `memoMiddleware.js` en tu proyecto y agrégalo a tu aplicación Express:

```js
const memoMiddleware = require('./memoMiddleware');

app.use(memoMiddleware({ max: 50, maxAge: 30000 }));
```

## Configuración

| Parámetro | Tipo | Descripción |
|-----------|------|-------------|
| `max` | `number` | Máximo de entradas en caché (por defecto: `50`) |
| `maxAge` | `number` | Tiempo de vida en milisegundos (por defecto: `30000`) |

## Comportamiento

Solo cachea peticiones `GET` y `HEAD`.
La expiracion se reinicia con cada acceso exitoso.
Cuando se alcanza `max`, se elimina automáticamente la entrada menos recientemente usada (LRU).
Las respuestas incluyen el header `X-Cache: HIT` o `X-Cache: MISS`.

## Pruebas

```bash
node Memomiddleware.test.js
```
