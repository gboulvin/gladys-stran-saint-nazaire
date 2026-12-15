// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user from the `config_schema` of
// `gladys-assistant-integration.json`. This module provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined`.
// -----------------------------------------------------------------------------

// Official open data of the network (Ycéo / STRAN), through the stable
// data.gouv.fr address that redirects to the current GTFS file.
export const DEFAULT_GTFS_URL =
  'https://www.data.gouv.fr/api/1/datasets/r/a1867718-7921-42a6-b672-c53b8c583aa3';

export const MAX_STOPS = 5;

// Defaults: they MUST stay consistent with the `default` values declared in the
// `config_schema` of the manifest.
export const DEFAULT_CONFIG = {
  stops: 'Hôtel de Ville',
  lines: '',
  alert_minutes: 5,
  gtfs_url: DEFAULT_GTFS_URL,
};

const splitList = (value) =>
  String(value ?? '')
    .split(/[,;]/)
    .map((item) => item.trim())
    .filter(Boolean);

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const alert = Number(raw.alert_minutes ?? DEFAULT_CONFIG.alert_minutes);
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    stops: String(raw.stops ?? DEFAULT_CONFIG.stops),
    lines: String(raw.lines ?? DEFAULT_CONFIG.lines),
    alert_minutes: Number.isFinite(alert)
      ? Math.min(30, Math.max(1, Math.round(alert)))
      : DEFAULT_CONFIG.alert_minutes,
    gtfs_url: String(raw.gtfs_url || DEFAULT_CONFIG.gtfs_url),
    // Parsed lists, derived from the two text fields above.
    stopList: splitList(raw.stops ?? DEFAULT_CONFIG.stops).slice(0, MAX_STOPS),
    lineList: splitList(raw.lines ?? DEFAULT_CONFIG.lines),
  };
}
