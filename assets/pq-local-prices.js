import { currencyForCountry, usesFixedEuroPrices } from '@theme/pq-country-currencies';

const target = '[data-pq-usd-cents]';
const maximumRateAge = 7 * 86400000;
const locale = document.documentElement.lang || 'en';
const euros = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', currencyDisplay: 'code' });
const originals = new WeakMap();
const estimates = new Map();
const pendingRates = new Map();
const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD' });
let snapshot;
let activeCountry;
let showFixedEuroPrices = false;
let estimate;

try {
  snapshot = JSON.parse(document.getElementById('PanquireExchangeRates')?.textContent || 'null');
} catch {
  snapshot = null;
}

function estimateFor(currency, rate, date) {
  const age = Date.now() - Date.parse(date);
  if (!Number.isFinite(rate) || rate <= 0 || !(age >= 0 && age < maximumRateAge)) return null;
  if (estimates.get(currency)?.rate !== rate) {
    const formatter = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'code' });
    estimates.set(currency, { rate, formatter, amounts: new Map() });
  }
  return estimates.get(currency);
}

function savedEstimate(currency) {
  if (snapshot?.base === 'USD') {
    const stored = estimateFor(currency, snapshot.rates?.[currency], snapshot.rateDates?.[currency] ?? snapshot.sourceDate);
    if (stored) return stored;
  }
  try {
    const quote = JSON.parse(sessionStorage.getItem('panquire-fx-' + currency) || 'null');
    return estimateFor(currency, quote?.rate, quote?.date);
  } catch {
    return null;
  }
}

function fetchEstimate(currency) {
  const pending = pendingRates.get(currency);
  if (pending) return pending;

  const url = new URL('https://api.frankfurter.dev/v2/rates');
  url.searchParams.set('base', 'USD');
  url.searchParams.set('quotes', currency);
  const request = fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(3500) })
    .then((response) => response.ok ? response.json() : null)
    .then((rows) => {
      if (!Array.isArray(rows)) return null;
      const quote = rows.find((row) => row?.base === 'USD' && row.quote === currency);
      const result = estimateFor(currency, quote?.rate, quote?.date);
      if (result) {
        try { sessionStorage.setItem('panquire-fx-' + currency, JSON.stringify(quote)); } catch { /* Storage is optional. */ }
      }
      return result;
    })
    .catch(() => null)
    .finally(() => pendingRates.delete(currency));
  pendingRates.set(currency, request);
  return request;
}

function updatePrice(element) {
  const cents = element.dataset.pqUsdCents;
  if (!cents || !Number.isSafeInteger(Number(cents))) return;

  const previous = originals.get(element);
  const text = element.textContent;
  // A Shopify section or variant update can replace either the original markup or its amount.
  const hasEstimate = previous?.rendered != null && text === previous.rendered;
  const original = hasEstimate && previous.cents !== cents
    ? usd.format(Number(cents) / 100)
    : hasEstimate ? previous.original : element.dataset.pqOriginalPrice ?? element.innerHTML;

  const fixedPrice = showFixedEuroPrices && element.hasAttribute('data-pq-eur-amount')
    ? Number(element.dataset.pqEurAmount) : undefined;
  element.toggleAttribute('data-pq-fixed-eur', fixedPrice !== undefined);

  if (fixedPrice === undefined && !estimate) {
    if (hasEstimate) element.innerHTML = original;
    originals.delete(element);
    return;
  }

  let rendered;
  if (fixedPrice !== undefined) {
    rendered = euros.format(fixedPrice);
  } else {
    const { rate, formatter, amounts } = estimate;
    if (!amounts.has(cents)) amounts.set(cents, formatter.format(Number(cents) * rate / 100));
    rendered = amounts.get(cents);
  }
  if (hasEstimate && previous.cents === cents && text === rendered) return;
  originals.set(element, { cents, original, rendered });
  if (text !== rendered) element.textContent = rendered;
}

function selectCountry(country, fetchMissingRate = true) {
  if (country !== activeCountry) {
    activeCountry = country;
    const currency = currencyForCountry(country);
    const needsConversion = document.body.dataset.pqCartCurrency === 'USD' && currency !== 'USD';
    showFixedEuroPrices = needsConversion && usesFixedEuroPrices(country);
    estimate = needsConversion ? savedEstimate(currency) : null;
    document.querySelectorAll(target).forEach(updatePrice);

    if (fetchMissingRate && needsConversion && !estimate) {
      fetchEstimate(currency).then((fallback) => {
        if (!fallback || currencyForCountry(activeCountry) !== currency || estimate) return;
        estimate = fallback;
        document.querySelectorAll(target).forEach(updatePrice);
      });
    }
  }
  document.documentElement.removeAttribute('data-pq-rates-pending');
}

selectCountry(document.body.dataset.pqCountry);
window.addEventListener('pageshow', (event) => {
  if (event.persisted) selectCountry(document.body.dataset.pqCountry);
});

document.addEventListener('submit', (event) => {
  if (event.defaultPrevented || !event.target.matches('.pq-header-location__panel') ||
    event.submitter?.name !== 'country_code') return;
  // Paint the selected currency immediately. Shopify still owns country, language, and shipping context.
  selectCountry(event.submitter.value, false);
});

new MutationObserver((records) => {
  if (document.body.dataset.pqCartCurrency !== 'USD') return;
  const changed = new Set();
  for (const record of records) {
    const owner = record.target.closest(target);
    if (owner) changed.add(owner);
    for (const node of record.addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.matches(target)) changed.add(node);
      node.querySelectorAll(target).forEach((element) => changed.add(element));
    }
  }
  changed.forEach(updatePrice);
}).observe(document.body, {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ['data-pq-usd-cents', 'data-pq-eur-amount'],
});
