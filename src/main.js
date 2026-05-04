import { Readable } from 'node:stream';

import { Actor, log } from 'apify';
import { parse } from 'csv-parse';

const DEFAULT_CSV_URL =
    'https://canadabuys.canada.ca/opendata/pub/openTenderNotice-ouvertAvisAppelOffres.csv';

const USER_AGENT = 'Apify-canadabuys-open-tenders (+https://apify.com)';

const COL_TITLE_EN = 'title-titre-eng';
const COL_TITLE_FR = 'title-titre-fra';
const COL_CATEGORY = 'procurementCategory-categorieApprovisionnement';
const COL_CLOSING = 'tenderClosingDate-appelOffresDateCloture';

/**
 * @param {string | undefined} value
 * @returns {string | null} YYYY-MM-DD or null if unparseable
 */
function closingDateToIsoDay(value) {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    const normalized = trimmed.replaceAll('/', '-');
    const match = normalized.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return null;
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/**
 * @param {Record<string, string>} record
 * @param {{
 *   titleContains?: string,
 *   procurementCategories?: string[],
 *   minClosingDate?: string,
 *   maxClosingDate?: string,
 * }} filters
 */
function recordMatches(record, filters) {
    const { titleContains, procurementCategories, minClosingDate, maxClosingDate } = filters;

    if (titleContains) {
        const needle = titleContains.toLowerCase();
        const hayEn = (record[COL_TITLE_EN] ?? '').toLowerCase();
        const hayFr = (record[COL_TITLE_FR] ?? '').toLowerCase();
        if (!hayEn.includes(needle) && !hayFr.includes(needle)) return false;
    }

    if (procurementCategories?.length) {
        const raw = (record[COL_CATEGORY] ?? '').trim();
        const cat = raw.replace(/^\*+/, '');
        if (!procurementCategories.includes(cat)) return false;
    }

    const closingIso = closingDateToIsoDay(record[COL_CLOSING]);
    if (minClosingDate || maxClosingDate) {
        if (!closingIso) return false;
        if (minClosingDate && closingIso < minClosingDate) return false;
        if (maxClosingDate && closingIso > maxClosingDate) return false;
    }

    return true;
}

await Actor.init();

const input = (await Actor.getInput()) ?? {};

const csvUrl = typeof input.csvUrl === 'string' && input.csvUrl.trim()
    ? input.csvUrl.trim()
    : DEFAULT_CSV_URL;

const maxItems = typeof input.maxItems === 'number' && input.maxItems > 0
    ? Math.floor(input.maxItems)
    : undefined;

const filters = {
    titleContains: typeof input.titleContains === 'string' && input.titleContains.trim()
        ? input.titleContains.trim()
        : undefined,
    procurementCategories: Array.isArray(input.procurementCategories)
        ? input.procurementCategories.filter((c) => typeof c === 'string' && c.trim())
        : undefined,
    minClosingDate: typeof input.minClosingDate === 'string' && input.minClosingDate.trim()
        ? input.minClosingDate.trim()
        : undefined,
    maxClosingDate: typeof input.maxClosingDate === 'string' && input.maxClosingDate.trim()
        ? input.maxClosingDate.trim()
        : undefined,
};

log.info(`Fetching CSV: ${csvUrl}`);

const response = await fetch(csvUrl, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(120_000),
});

if (!response.ok) {
    throw new Error(`Failed to download CSV: HTTP ${response.status} ${response.statusText}`);
}

if (!response.body) {
    throw new Error('Response has no body');
}

const source = Readable.fromWeb(response.body);

const parser = source.pipe(
    parse({
        columns: true,
        bom: true,
        relax_quotes: true,
        skip_empty_lines: true,
    }),
);

let pushed = 0;
let scanned = 0;

for await (const record of parser) {
    scanned += 1;
    if (typeof record !== 'object' || record === null) continue;

    if (!recordMatches(/** @type {Record<string, string>} */ (record), filters)) {
        continue;
    }

    await Actor.pushData(record);
    pushed += 1;

    if (maxItems !== undefined && pushed >= maxItems) {
        log.info(`Reached maxItems=${maxItems}, stopping early.`);
        source.destroy();
        parser.destroy();
        break;
    }
}

log.info(`Scanned ${scanned} CSV row(s), pushed ${pushed} dataset item(s).`);

await Actor.exit();
