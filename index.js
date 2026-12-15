// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. The logic
// lives in src/ (timetable, stops, scenes, widget).
//
// Environment variables provided by the Gladys supervisor (read by the SDK):
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { network } from './src/network.js';
import {
  buildDiscoveredDevices,
  createDepartureNotifier,
  findStation,
  publishStop,
} from './src/stops.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';
import { checkStops } from './src/actions.js';

const gladys = new GladysIntegration();

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

const notifyDepartures = createDepartureNotifier();

// Load the timetable, publish the stops, and report the status.
async function publishStops() {
  const schedule = await network.getSchedule(config);
  if (schedule.stations.length > 0) {
    await gladys.publishDiscoveredDevices(buildDiscoveredDevices(gladys, schedule));
    await gladys.setConnectionStatus(true);
  } else {
    await gladys.setConnectionStatus(false, {
      en: 'No stop found: check the stops in the configuration.',
      fr: 'Aucun arrêt trouvé : vérifiez les arrêts dans la configuration.',
      de: 'Keine Haltestelle gefunden: Haltestellen in der Konfiguration prüfen.',
      es: 'Ninguna parada encontrada: revise las paradas en la configuración.',
    });
  }
  return schedule;
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the stops');
  await publishStops();
});

// --- Polling: once a minute per stop, computed from the timetable ------------
gladys.onPoll(async (device) => {
  const schedule = await network.getSchedule(config);
  const station = findStation(gladys, schedule, device.external_id);
  if (!station) {
    logger.debug(`onPoll skipped (stop no longer followed) for ${device.external_id}`);
    return;
  }
  await publishStop(gladys, schedule, station);
  await notifyDepartures(gladys, schedule, station, config);
});

// --- Manifest actions: buttons in the Configuration screen -------------------
gladys.onAction('check_stops', () => checkStops(config));

// --- Scene actions -----------------------------------------------------------
for (const [actionKey, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(actionKey, (fields) => handler(gladys, { fields, config }));
}

// --- Dashboard widgets -------------------------------------------------------
for (const [widgetKey, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(widgetKey, (request) => widget.get(gladys, { ...request, config }));
  if (typeof widget.action === 'function') {
    gladys.onWidgetAction(widgetKey, (actionKey, params, { settings }) =>
      widget.action(gladys, { actionKey, params, settings, config }),
    );
  }
}

// --- Configuration updated by the user ---------------------------------------
gladys.onConfigUpdated(async (newConfig) => {
  logger.info('onConfigUpdated -> new configuration received');
  config = normalizeConfig(newConfig);
  await publishStops();
  refreshWidgets(gladys);
});

// --- Connection lifecycle ----------------------------------------------------
gladys.on('connected', async () => {
  try {
    config = normalizeConfig(await gladys.getConfig());
    await publishStops();
    refreshWidgets(gladys);
  } catch (err) {
    logger.error('Post-connection initialization failed', err);
    await gladys
      .setConnectionStatus(false, {
        en: 'Initialization failed, check the integration logs.',
        fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
        de: 'Initialisierung fehlgeschlagen, Logs der Integration prüfen.',
        es: 'La inicialización falló, revise los registros de la integración.',
      })
      .catch(() => {});
  }
});

// --- Graceful shutdown (SIGTERM/SIGINT) --------------------------------------
gladys.handleShutdown((signal) => {
  logger.info(`Received ${signal} -> graceful shutdown`);
});

// --- Startup -----------------------------------------------------------------
logger.info('Starting the STRAN Saint-Nazaire integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
