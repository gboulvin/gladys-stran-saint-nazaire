// -----------------------------------------------------------------------------
// Dashboard widget: the next departures of a followed stop. The content is
// declarative (text, value, status, button...): the core renders it with its
// own theme and translations.
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { network } from './network.js';
import { formatTime, nextDepartures } from './gtfs.js';
import { FEATURE, findStation } from './stops.js';

const logger = createLogger({ name: 'widgets' });

// Widget key, as declared in the manifest `widgets` field.
export const NEXT_DEPARTURES_WIDGET = 'next_departures';

const ACTIONS = { REFRESH: 'refresh_schedule' };

const MAX_ROWS = 5;

const text = (en, fr, de, es) => ({ en, fr, de, es });

const truncate = (value, max) => (value.length > max ? `${value.slice(0, max - 1)}…` : value);

function minutesLabel(minutes) {
  if (minutes >= 60) {
    return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
  }
  return `${minutes} min`;
}

export const WIDGETS = {
  [NEXT_DEPARTURES_WIDGET]: {
    // `settings.device` is the stop chosen for this widget instance; the first
    // followed stop is used when none is chosen.
    async get(gladys, { settings, config, now = new Date() }) {
      logger.debug(`onWidgetGet <- ${NEXT_DEPARTURES_WIDGET}`);
      const schedule = await network.getSchedule(config);
      const station =
        findStation(gladys, schedule, settings?.device) ?? schedule.stations[0] ?? undefined;
      if (!station) {
        return {
          ttl_seconds: 300,
          components: [
            {
              type: 'text',
              text: text(
                'No stop found: check the stops in the configuration.',
                'Aucun arrêt trouvé : vérifiez les arrêts dans la configuration.',
                'Keine Haltestelle gefunden: Haltestellen in der Konfiguration prüfen.',
                'Ninguna parada encontrada: revise las paradas en la configuración.',
              ),
            },
          ],
        };
      }

      const departures = nextDepartures(schedule, station.id, now, { limit: MAX_ROWS });
      const ids = gladys.externalIds('stop', station.id);
      const components = [
        { type: 'text', text: truncate(station.name, 40), variant: 'heading' },
        // Live tile: follows the published states, no refresh needed.
        {
          type: 'value',
          label: text('Next departure', 'Prochain passage', 'Nächste Abfahrt', 'Próxima salida'),
          icon: 'clock',
          device_feature: ids.feature(FEATURE.NEXT_MINUTES),
        },
      ];
      if (departures.length > 0) {
        components.push({
          type: 'status',
          items: departures.map((departure, index) => ({
            label: truncate(`${departure.line} → ${departure.headsign}`, 40),
            value: `${minutesLabel(departure.minutes)} (${formatTime(departure.at)})`,
            icon: 'truck',
            color: index === 0 ? WIDGET_COLORS.PRIMARY : WIDGET_COLORS.NEUTRAL,
          })),
        });
      } else {
        components.push({
          type: 'text',
          text: text(
            'No departure in the next 24 hours.',
            'Aucun passage dans les prochaines 24 heures.',
            'Keine Abfahrt in den nächsten 24 Stunden.',
            'Ninguna salida en las próximas 24 horas.',
          ),
        });
      }
      // The content budget allows two texts: the caption only goes with a list.
      if (departures.length > 0) {
        components.push({
          type: 'text',
          text: text(
            'Scheduled times (no real-time data).',
            'Horaires théoriques (pas de temps réel).',
            'Fahrplanzeiten (keine Echtzeitdaten).',
            'Horarios teóricos (sin tiempo real).',
          ),
          variant: 'caption',
        });
      }
      components.push({
        type: 'button',
        label: text(
          'Refresh timetable',
          'Actualiser les horaires',
          'Fahrplan aktualisieren',
          'Actualizar horarios',
        ),
        icon: 'refresh-cw',
        style: 'secondary',
        action: { key: ACTIONS.REFRESH },
      });
      // Minutes go by: re-pull every minute.
      return { ttl_seconds: 60, components };
    },

    // Resolve a toast (≤ 200 characters). `params` are declared by the content
    // above and sent back as-is: the handler never receives user input.
    async action(gladys, { actionKey, config }) {
      logger.info(`onWidgetAction <- ${NEXT_DEPARTURES_WIDGET}.${actionKey}`);
      if (actionKey === ACTIONS.REFRESH) {
        const schedule = await network.getSchedule(config, { force: true });
        return text(
          `Timetable updated (${schedule.stations.length} stop(s)).`,
          `Horaires mis à jour (${schedule.stations.length} arrêt(s)).`,
          `Fahrplan aktualisiert (${schedule.stations.length} Haltestelle(n)).`,
          `Horarios actualizados (${schedule.stations.length} parada(s)).`,
        );
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget NOW instead of waiting
 * for the content TTL (after a config change or a reconnection).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
