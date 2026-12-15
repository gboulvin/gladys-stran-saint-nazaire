# STRAN Saint-Nazaire

Próximas salidas de los autobuses de la red de Saint-Nazaire (STRAN / Ycéo), como sensores, disparadores de escena y widget de panel.

> **Horarios teóricos.** La red solo publica sus horarios como open data (GTFS), no la posición en tiempo real. Las salidas son las del horario: un retraso no se indica.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **STRAN Saint-Nazaire** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

La integración usa la nube: descarga los horarios una vez al día (unos 2,5 MB) y guarda una copia para funcionar si el servidor no está disponible. Sin cuenta ni clave de API.

| Campo                            | Significado                                                                                                                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paradas a seguir                 | Nombres de las paradas, separados por comas (máximo 5), p. ej. `Hôtel de Ville, Gavy`. Acentos y mayúsculas no importan. Todos los andenes y sentidos de una parada se agrupan. |
| Líneas a conservar               | Opcional, p. ej. `H1, 4`. Vacío = todas las líneas de la red urbana.                                                                                                            |
| Aviso antes de la salida         | Plazo en minutos (1 a 30, 5 por defecto) del disparador _Salida inminente_.                                                                                                     |
| Dirección de los horarios (GTFS) | Avanzado. Por defecto, el flujo oficial.                                                                                                                                        |

El botón **Comprobar paradas y horarios** descarga de nuevo los horarios e indica qué paradas se han encontrado.

## Dispositivos

Cada parada seguida es un dispositivo con tres sensores que se actualizan cada minuto:

- **Próxima salida (minutos)** y **Salida siguiente (minutos)**: `1440` significa ninguna salida en las próximas 24 horas;
- **Próxima salida**: texto como `H1 → Montoir l'Ormois, 08:00`.

Abra la pestaña Descubrimiento de la integración y añada las paradas.

## Escenas y paneles

**Disparador**

- _Salida inminente_: se activa una vez por autobús, cuando sale dentro del plazo de aviso. Filtros: parada, línea. Variables: `stop`, `line`, `headsign`, `minutes`, `time`.

**Acciones**

- _Obtener la próxima salida_: para una parada (y opcionalmente una línea). Salidas: `found`, `minutes`, `line`, `headsign`, `time`. Si no se encuentra nada, `found` es falso (la acción no falla).
- _Actualizar los horarios_: descarga de nuevo los horarios. Salida: `stops` (número de paradas seguidas).

**Widget**

- _Próximas salidas_: los cinco próximos autobuses de una parada (se elige en los ajustes del widget, la primera por defecto), un mosaico en directo de la próxima salida y un botón para actualizar los horarios.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-stran-saint-nazaire/issues).

Datos: [open data STRAN / Ycéo](https://transport.data.gouv.fr/datasets/yceo-arrets-horaires-et-lignes-urbaines-et-scolaires-gtfs-1).
